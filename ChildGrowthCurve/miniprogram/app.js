var repoFactory = require('./repositories/interface');
var ChildService = require('./services/child');
var RecordService = require('./services/record');
var localRaw = require('./repositories/local/index');

var DEMO_CHILD_ID = null;

function initDemoDataIfEmpty() {
  var userId = localRaw.LOCAL_USER_ID;
  var children = localRaw.listChildren(userId);
  if (!children.length) {
    var child = localRaw.createChild(userId, {
      name: '小芽儿',
      birthday: '2021-08-15',
      birthHeight: 50,
      birthWeight: 3.2,
      birthHead: 34,
      gender: 'female',
      avatar: '/assets/images/avatar-child.jpg',
      note: ''
    });
    DEMO_CHILD_ID = child.id;
    localRaw.upsertSettings(userId, { currentChildId: child.id });
    var records = [
      {
        childId: child.id,
        date: '2023-10-20',
        height: 92.0,
        weight: 13.5,
        head: 48.0,
        source: 'manual'
      },
      {
        childId: child.id,
        date: '2023-09-15',
        height: 91.8,
        weight: 12.9,
        head: 48.8,
        source: 'manual'
      },
      {
        childId: child.id,
        date: '2023-08-10',
        height: 90.5,
        weight: 12.5,
        head: 48.5,
        source: 'manual'
      }
    ];
    localRaw.bulkCreateRecords(userId, records);
  } else {
    DEMO_CHILD_ID = (children[0] || {}).id;
  }
}

function createAppContext() {
  var repos = repoFactory.createRepositories('local');
  var childService = new ChildService(repos);
  var recordService = new RecordService(repos, childService);
  return {
    repos: repos,
    childService: childService,
    recordService: recordService
  };
}

App({
  globalData: {
    designWidth: 390
  },
  onLaunch: function () {
    initDemoDataIfEmpty();
    var ctx = createAppContext();
    this.$repos = ctx.repos;
    this.$child = ctx.childService;
    this.$record = ctx.recordService;
  },
  _DEV_getDemoChildId: function () {
    return DEMO_CHILD_ID;
  }
});
