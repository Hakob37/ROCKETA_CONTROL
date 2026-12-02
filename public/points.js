window.ROCKETA_POINTS_CONFIG = {
  initialPoints: 100,
  minimumPoints: 0,
  maximumPoints: 120,
  monitoringThreshold: 50,
  deductions: {
    lateness: 2,
    unexcusedAbsence: 15,
    disciplinaryViolation: 5
  },
  rewards: {
    cleanMonth: 10,
    highPerformance: 5,
    timelyObligations: 3
  }
};

window.queueMonitoringNotification = async function (
  transaction, db, courierId, courier, before, after, source, recordId
) {
  const config = window.ROCKETA_POINTS_CONFIG;
  if (!(before >= config.monitoringThreshold && after < config.monitoringThreshold)) {
    return;
  }

  const notificationRef = db.collection('notifications')
    .doc(`low_points_${courierId}_${source}_${recordId}`);
  window.__rocketaTestLog?.('Ծանուցման փաստաթղթի ընթերցումը սկսվեց։');
  const notificationDoc = await transaction.get(notificationRef);
  window.__rocketaTestLog?.('Ծանուցման փաստաթղթի ընթերցումն ավարտվեց։');

  window.__rocketaTestLog?.('Ծանուցման փաստաթուղթը կարդացվեց։');
  if (!notificationDoc.exists) {
    const name = [courier.name, courier.surname].filter(Boolean).join(' ') || 'Առաքիչ';
    window.__rocketaTestLog?.('Ծանուցման տվյալների պատրաստումը սկսվեց։');
    const notificationData = {
      type: 'low_points',
      title: 'Առաքիչը անցել է հատուկ վերահսկողության',
      message: `${name} — միավորները՝ ${after}`,
      courierId,
      courierName: name,
      points: after,
      source,
      sourceRecordId: recordId,
      status: 'unread'
    };
    window.__rocketaTestLog?.('Հիմնական դաշտերը պատրաստ են։');

    window.__rocketaTestLog?.('adminUid-ի ստուգումը սկսվեց։');
    notificationData.adminUid = null;
    window.__rocketaTestLog?.('adminUid-ի ստուգումն ավարտվեց։');

    window.__rocketaTestLog?.('serverTimestamp-ի ստուգումը սկսվեց։');
    notificationData.createdAt = firebase.firestore.FieldValue.serverTimestamp();
    window.__rocketaTestLog?.('serverTimestamp-ի ստուգումն ավարտվեց։');

    window.__rocketaTestLog?.('transaction.set-ը կանչվում է։');
    transaction.set(notificationRef, notificationData);
    window.__rocketaTestLog?.('transaction.set-ը ավարտվեց։');
  }
  window.__rocketaTestLog?.('Ծանուցման ֆունկցիան վերադարձնում է արդյունքը։');
};

window.applyCourierPointChange = async function ({
  courierId,
  source,
  recordId,
  delta,
  reason,
  violationDate
}) {
  if (!courierId || !source || !recordId || !Number.isFinite(delta)) {
    throw new Error('Միավորների փոփոխության տվյալները թերի են։');
  }

  const db = firebase.firestore();
  const courierRef = db.collection('couriers').doc(courierId);
  const historyId = `${source}_${recordId}`;
  const historyRef = db.collection('courierPointHistory').doc(historyId);

  const adminUid = firebase.auth().currentUser?.uid || null;

  return db.runTransaction(async transaction => {
    const historyDoc = await transaction.get(historyRef);

    if (historyDoc.exists) {
      return { applied: false, duplicate: true };
    }

    const courierDoc = await transaction.get(courierRef);

    if (!courierDoc.exists) {
      throw new Error('Առաքիչը չի գտնվել։');
    }

    const courier = courierDoc.data();
    const before = Number.isFinite(Number(courier.points))
      ? Number(courier.points)
      : window.ROCKETA_POINTS_CONFIG.initialPoints;

    const after = Math.min(
      window.ROCKETA_POINTS_CONFIG.maximumPoints,
      Math.max(
        window.ROCKETA_POINTS_CONFIG.minimumPoints,
        before + delta
      )
    );

    const actualChange = after - before;
    const pointsStatus = after < window.ROCKETA_POINTS_CONFIG.monitoringThreshold
      ? 'monitoring'
      : 'normal';

    await window.queueMonitoringNotification(
      transaction, db, courierId, courier, before, after, source, recordId
    );

    transaction.update(courierRef, {
      points: after,
      pointsStatus,
      pointsUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    transaction.set(historyRef, {
      courierId,
      source,
      sourceRecordId: recordId,
      change: actualChange,
      requestedChange: delta,
      pointsBefore: before,
      pointsAfter: after,
      reason: reason || 'Միավորների փոփոխություն',
      violationDate: violationDate || null,
      adminUid: adminUid || null,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    return {
      applied: true,
      before,
      after,
      change: actualChange,
      pointsStatus
    };
  });
};

window.approveLatenessWithPoints = async function (recordId) {
  const db = firebase.firestore();
  const recordRef = db.collection('lateness').doc(recordId);
  const adminUid = firebase.auth().currentUser?.uid || null;

  return db.runTransaction(async transaction => {
    const recordDoc = await transaction.get(recordRef);

    if (!recordDoc.exists) {
      throw new Error('Ուշացման գրառումը չի գտնվել։');
    }

    const record = recordDoc.data();

    if (!record.courierId) {
      throw new Error('Գրառման մեջ առաքիչի ID-ն բացակայում է։');
    }

    const historyRef = db.collection('courierPointHistory')
      .doc(`lateness_${recordId}`);
    const notificationRef = db.collection('notifications')
      .doc(`lateness_${recordId}`);

    const historyDoc = await transaction.get(historyRef);
    const notificationDoc = await transaction.get(notificationRef);

    if (record.status === 'approved') {
      if (notificationDoc.exists) {
        return { applied: false, alreadyApproved: true, notificationExists: true };
      }

      if (!historyDoc.exists) {
        throw new Error('Ուշացումն արդեն հաստատված է, բայց միավորների պատմությունը չի գտնվել։');
      }

      const history = historyDoc.data();
      const courierName = record.courierName || 'Առաքիչ';
      const fine = Number(record.fine) || 0;
      const points = Number(history.pointsAfter) || 0;

      transaction.set(notificationRef, {
        audience: 'admin',
        type: 'lateness_approved',
        title: 'Առաքիչի ուշացումը հաստատվել է',
        message: `${courierName} — ուշացում՝ ${record.minutes || 0} րոպե, տուգանք՝ ${fine.toLocaleString('hy-AM')} դրամ, մնացած միավորներ՝ ${points}`,
        courierId: record.courierId,
        courierName,
        minutes: Number(record.minutes) || 0,
        fine,
        points,
        source: 'lateness',
        sourceRecordId: recordId,
        status: 'unread',
        adminUid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      return { applied: false, alreadyApproved: true, notificationCreated: true };
    }

    if (record.status !== 'pending') {
      throw new Error('Այս գրառումն այլևս հաստատման ենթակա չէ։');
    }

    let before = null;
    let after = null;
    let pointsStatus = null;
    let courierName = record.courierName || 'Առաքիչ';

    if (!historyDoc.exists) {
      const courierRef = db.collection('couriers').doc(record.courierId);
      const courierDoc = await transaction.get(courierRef);

      if (!courierDoc.exists) {
        throw new Error('Առաքիչը չի գտնվել։');
      }

      const config = window.ROCKETA_POINTS_CONFIG;
      const courier = courierDoc.data();

      before = Number.isFinite(Number(courier.points))
        ? Number(courier.points)
        : config.initialPoints;
      after = Math.max(config.minimumPoints, before - config.deductions.lateness);
      pointsStatus = after < config.monitoringThreshold ? 'monitoring' : 'normal';

      courierName = record.courierName ||
        `${courier.name || ''} ${courier.surname || ''}`.trim() ||
        'Առաքիչ';

      await window.queueMonitoringNotification(
        transaction, db, record.courierId, courier, before, after, 'lateness', recordId
      );

      transaction.update(courierRef, {
        points: after,
        pointsStatus,
        fineBalance: (Number(courier.fineBalance) || 0) + Math.max(0, Number(record.fine) || 0),
        fineTotal: (Number(courier.fineTotal) || Number(courier.fineBalance) || 0) + Math.max(0, Number(record.fine) || 0),
        pointsUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      transaction.set(historyRef, {
        courierId: record.courierId,
        source: 'lateness',
        sourceRecordId: recordId,
        change: after - before,
        requestedChange: -config.deductions.lateness,
        pointsBefore: before,
        pointsAfter: after,
        reason: `Ուշացում՝ ${record.minutes || 0} րոպե`,
        adminUid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } else {
      after = Number(historyDoc.data().pointsAfter) || 0;
    }

    const fine = Number(record.fine) || 0;

    if (!notificationDoc.exists) {
      transaction.set(notificationRef, {
        audience: 'admin',
        type: 'lateness_approved',
        title: 'Առաքիչի ուշացումը հաստատվել է',
        message: `${courierName} — ուշացում՝ ${record.minutes || 0} րոպե, տուգանք՝ ${fine.toLocaleString('hy-AM')} դրամ, մնացած միավորներ՝ ${after}`,
        courierId: record.courierId,
        courierName,
        minutes: Number(record.minutes) || 0,
        fine,
        points: after,
        source: 'lateness',
        sourceRecordId: recordId,
        status: 'unread',
        adminUid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    transaction.update(recordRef, {
      status: 'approved',
      reviewedAt: firebase.firestore.FieldValue.serverTimestamp(),
      reviewedBy: adminUid
    });

    return { applied: !historyDoc.exists, before, after, pointsStatus };
  });
};


window.approveUnexcusedAbsenceWithPoints = async function (recordId) {
  const db = firebase.firestore();
  const absenceRef = db.collection('absences').doc(recordId);
  const historyRef = db.collection('courierPointHistory').doc(`absence_${recordId}`);
  const notificationRef = db.collection('notifications').doc(`absence_unexcused_${recordId}`);
  const adminUid = firebase.auth().currentUser?.uid || null;

  return db.runTransaction(async transaction => {
    const absenceDoc = await transaction.get(absenceRef);
    if (!absenceDoc.exists) throw new Error('Բացակայության գրառումը չի գտնվել։');

    const absence = absenceDoc.data();
    const historyDoc = await transaction.get(historyRef);
    const notificationDoc = await transaction.get(notificationRef);

    if (absence.status === 'unexcused') {
      if (notificationDoc.exists || !historyDoc.exists) {
        return {
          applied: false,
          alreadyApproved: true,
          notificationExists: notificationDoc.exists
        };
      }

      const oldHistory = historyDoc.data();
      const after = Number(oldHistory.pointsAfter);
      transaction.set(notificationRef, {
        audience: 'admin',
        type: 'absence_unexcused',
        title: 'Առաքիչը չի ներկայացել աշխատանքի',
        message: `${absence.courierName || 'Առաքիչ'} — առանց զգուշացման աշխատանքի չի ներկայացել։ Տուգանք՝ 5,000 դրամ, արգելափակում՝ 72 ժամ, մնացած միավորներ՝ ${after}.`,
        courierId: absence.courierId,
        courierName: absence.courierName || 'Առաքիչ',
        reason: absence.reason || 'Առանց զգուշացման աշխատանքի չներկայանալ',
        fine: 5000,
        blockDurationHours: 72,
        blockEndAt: absence.blockEndAt || null,
        points: after,
        source: 'absence',
        sourceRecordId: recordId,
        status: 'unread',
        adminUid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      return { applied: false, alreadyApproved: true, notificationCreated: true };
    }

    if (absence.status !== 'pending') {
      throw new Error('Այս գրառումն այլևս հաստատման ենթակա չէ։');
    }
    if (!absence.courierId) throw new Error('Առաքիչի ID-ն բացակայում է։');

    const courierRef = db.collection('couriers').doc(absence.courierId);
    const courierDoc = await transaction.get(courierRef);
    if (!courierDoc.exists) throw new Error('Առաքիչը չի գտնվել։');

    const now = firebase.firestore.Timestamp.now();
    const blockApprovalAt = absence.blockApprovalAt || now;
    const blockEndAt = absence.blockEndAt || firebase.firestore.Timestamp.fromDate(
      new Date(blockApprovalAt.toDate().getTime() + 72 * 60 * 60 * 1000)
    );

    const courier = courierDoc.data();
    const config = window.ROCKETA_POINTS_CONFIG;
    let before;
    let after;
    let pointsStatus;

    if (historyDoc.exists) {
      const oldHistory = historyDoc.data();
      before = Number(oldHistory.pointsBefore);
      after = Number(oldHistory.pointsAfter);
      pointsStatus = after < config.monitoringThreshold ? 'monitoring' : 'normal';
    } else {
      before = Number.isFinite(Number(courier.points))
        ? Number(courier.points)
        : config.initialPoints;
      after = Math.max(0, before - config.deductions.unexcusedAbsence);
      pointsStatus = after < config.monitoringThreshold ? 'monitoring' : 'normal';

      await window.queueMonitoringNotification(
        transaction, db, absence.courierId, courier, before, after, 'absence', recordId
      );
    }

    transaction.update(absenceRef, {
      status: 'unexcused',
      reviewedAt: now,
      reviewedBy: adminUid,
      fine: 5000,
      blockDurationHours: 72,
      blockApprovalAt,
      blockEndAt
    });

    if (!historyDoc.exists) {
      transaction.update(courierRef, {
        points: after,
        pointsStatus,
        pointsUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      transaction.set(historyRef, {
        courierId: absence.courierId,
        source: 'absence',
        sourceRecordId: recordId,
        change: after - before,
        requestedChange: -config.deductions.unexcusedAbsence,
        pointsBefore: before,
        pointsAfter: after,
        reason: 'Չհիմնավորված բացակայություն',
        adminUid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    transaction.set(notificationRef, {
      audience: 'admin',
      type: 'absence_unexcused',
      title: 'Առաքիչը չի ներկայացել աշխատանքի',
      message: `${absence.courierName || courier.name || 'Առաքիչ'} — առանց զգուշացման աշխատանքի չի ներկայացել։ Տուգանք՝ 5,000 դրամ, արգելափակում՝ 72 ժամ, մնացած միավորներ՝ ${after}.`,
      courierId: absence.courierId,
      courierName: absence.courierName || courier.name || 'Առաքիչ',
      reason: absence.reason || 'Առանց զգուշացման աշխատանքի չներկայանալ',
      fine: 5000,
      blockDurationHours: 72,
      blockEndAt,
      points: after,
      source: 'absence',
      sourceRecordId: recordId,
      status: 'unread',
      adminUid,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    return {
      applied: !historyDoc.exists,
      before,
      after,
      pointsStatus,
      notificationCreated: true
    };
  });
};


// Կառավարչի կողմից հաստատվող դրական խրախուսումներ
window.awardCourierReward = async function ({
  courierId,
  rewardType,
  recordId,
  month,
  confirmedNoViolations,
  reason
}) {
  const config = window.ROCKETA_POINTS_CONFIG;
  const rewardTypes = {
    cleanMonth: {
      source: 'reward_cleanMonth',
      points: config.rewards.cleanMonth,
      title: 'Մեկ ամիս առանց խախտումների'
    },
    highPerformance: {
      source: 'reward_highPerformance',
      points: config.rewards.highPerformance,
      title: 'Բարձր կատարողական'
    },
    timelyObligations: {
      source: 'reward_timelyObligations',
      points: config.rewards.timelyObligations,
      title: 'Պարտավորությունների ժամանակին կատարում'
    }
  };

  const reward = rewardTypes[rewardType];

  if (!reward) {
    throw new Error('Խրախուսման տեսակը սխալ է։');
  }

  if (!courierId) {
    throw new Error('Առաքիչը նշված չէ։');
  }

  let uniqueRecordId = recordId;

  if (rewardType === 'cleanMonth') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) {
      throw new Error('Նշիր ճիշտ ամիսը՝ YYYY-MM ձևաչափով։');
    }

    if (confirmedNoViolations !== true) {
      throw new Error('Պետք է հաստատել, որ տվյալ ամսում խախտում չի եղել։');
    }

    uniqueRecordId = `${courierId}_${month}`;
  } else if (!recordId) {
    throw new Error('Խրախուսման գրառման ID-ն պարտադիր է։');
  }

  return window.applyCourierPointChange({
    courierId,
    source: reward.source,
    recordId: uniqueRecordId,
    delta: reward.points,
    reason: reason || reward.title,
    violationDate: null
  });
};
