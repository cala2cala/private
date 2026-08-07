var local = require('./local/index');

function createRepositories(backend) {
  if (!backend || backend === 'local') {
    return {
      getCurrentUserId: local.getCurrentUserId,
      getUser: local.getUser,
      updateUser: local.updateUser,
      child: {
        list: local.listChildren,
        get: local.getChild,
        create: local.createChild,
        update: local.updateChild,
        softDelete: local.softDeleteChild,
        hardDelete: local.hardDeleteChild,
        listDirty: local.listDirtyChildren,
        markSynced: local.markChildrenSynced
      },
      record: {
        listByChild: local.listRecordsByChild,
        listByDateRange: local.listRecordsByDateRange,
        get: local.getRecord,
        getLatest: local.getLatestRecord,
        create: local.createRecord,
        bulkCreate: local.bulkCreateRecords,
        update: local.updateRecord,
        softDelete: local.softDeleteRecord,
        listDirty: local.listDirtyRecords,
        markSynced: local.markRecordsSynced
      },
      settings: {
        get: local.getSettings,
        upsert: local.upsertSettings
      },
      _raw: local
    };
  }
  throw new Error('Backend not implemented: ' + backend);
}

module.exports = {
  createRepositories: createRepositories,
  LOCAL_USER_ID: local.LOCAL_USER_ID
};
