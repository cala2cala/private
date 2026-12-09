## 产出 2：自研 JSON 配置化高级渲染表单

**T11｜入参JSON示例**

```json
[
  {
    label: '基础信息',
    itemKey: 'group1',
    is: 'div', // 容器类型
    children: [
      {
        label: '用户名',
        itemKey: 'username',
        is: 'el-input',
        placeholder: '请输入用户名',
        rules: [{ required: true, message: '用户名不能为空', trigger: 'blur' }]
      },
      {
        label: '角色',
        itemKey: 'role',
        is: 'el-select',
        options: [
          { label: '管理员', value: 'admin' },
          { label: '开发者', value: 'developer' },
          { label: '普通用户', value: 'user' }
        ]
      },
      {
        label: '外部链接',
        itemKey: 'link',
        is: 'CommonLink',
        text: '访问 Vue.js 官网',
        href: 'https://vuejs.org',
        target: '_blank'
      }
    ]
  },
  {
    label: '动态设置',
    itemKey: 'group2',
    is: 'div',
    children: [
      {
        label: '年龄',
        itemKey: 'age',
        is: 'el-input-number',
        min: 0,
        max: 100
      },
      {
        label: '特殊权限',
        itemKey: 'permission',
        is: 'el-switch',
        // 只有管理员能看到这个开关
        show: [
          {
            judgeFrom: 'role',
            judgeType: IJudgeOperate.equal,
            judgeValue: 'admin'
          }
        ]
      },
      {
        label: '动态提示',
        itemKey: 'dynamic_input',
        is: 'el-input',
        // 根据年龄动态改变 placeholder
        placeholder: [
          {
            judgeFrom: 'age',
            judgeType: IJudgeOperate.gte,
            judgeValue: 18,
            _placeholder: '你已成年，请输入成年人专属内容'
          },
          {
            judgeFrom: 'age',
            judgeType: IJudgeOperate.lt,
            judgeValue: 18,
            _placeholder: '未成年人请在监护人陪同下输入'
          }
        ]
      }
    ]
  },
  {
    label: '嵌套数据测试',
    itemKey: 'nested_group',
    is: 'div',
    children: [
      {
        label: '二级字段',
        itemKey: 'nested.level2', // 支持点语法
        is: 'el-input',
        placeholder: '测试嵌套字段绑定'
      }
    ]
  },
  {
    label: '关联验证测试',
    itemKey: 'link_group',
    is: 'div',
    children: [
      {
        label: '密码',
        itemKey: 'password',
        is: 'el-input',
        type: 'password',
        placeholder: '修改我会触发确认密码的验证',
        linkValidateKey: ['confirm_password']
      },
      {
        label: '确认密码',
        itemKey: 'confirm_password',
        is: 'el-input',
        type: 'password',
        placeholder: '我会根据密码的变化自动校验',
        rules: [
          { required: true, message: '请再次输入密码', trigger: 'blur' },
          {
            judgeFrom: 'confirm_password',
            judgeType: IJudgeOperate.notequal,
            judgeValue: '${password}',
            _message: '两次输入密码不一致',
            _trigger: 'blur'
          }
        ]
      }
    ]
  }
]
```
**T11｜为什么自研，不用 Formily / Ant Design 动态表单 / react-hook-form？**
- 本项目要的不是"一个表单库"，而是一套"用 JSON 描述、由 Vue 原生响应式驱动的轻量 DSL 渲染引擎"。 Formily 太重且接管数据层、antd 动态表单不声明式且绑死 UI 库、react-hook-form 跨生态不可用，三者都偏离了「薄引擎 + 业务持有数据 + 原子化 O(1) 联动 + 可教学」的定位，所以自研一个几百行的 FormDsl / FormDslItem 反而最贴合。

**T12｜JSON DSL 怎么描述一个复杂表单？**
- 自定义 DSL，递归嵌套分组。字段节点大概有哪些关键属性？
- 每个能力一句话 + 一个最小例子，别念类型定义：

- 递归嵌套分组 — children + 容器节点，应对多级分组/分区：

- "一个 item 带 children 就变成分组容器，引擎递归渲染，支持无限层级。"

- 显隐/禁用联动 — 条件数组 show: [{judgeFrom, judgeType, judgeValue}]：

- "角色选 admin 才显示'特殊权限'开关，条件写成数组，引擎默认用 every 聚合多条规则。"

- 动态占位符 / 动态选项 / 跨字段校验 — 把"条件→取值"写进配置：

- "年龄≥18 时 placeholder 变'成年人内容'；两次密码不一致，用 judgeValue:'${password}' 引用别的字段，再配 linkValidateKey 反向触发校验。"

- 远程选项 & 业务组件注入 — options 传 remoteKey 拉远程，is 指向自定义组件（自动扫描发现）：

- "下拉选项能静态、能动态算、能远程拉；业务组件如 CommonLink 不写进引擎，靠自动发现注入，框架和业务彻底解耦。

**T13｜渲染引擎怎么把 JSON 变成 UI？（你刚被问住相关）**
- 引擎是一条配置 → 原子化 computed → VNode的流水线。核心组件就两个：FormDsl 是壳（包 el-form + 遍历配置），FormDslItem 是叶子/容器节点（递归渲染）。难点不在'生成 UI'，而在'用 Vue 的依赖追踪做精准联动'——每个节点用 computed 把联动逻辑下沉到自身，而不是顶层 watch 全量重算。

**T14｜规则校验怎么实现？（你刚被问住，重点）**
- 用声明式规则表达字段约束。
- 规则校验是声明式的：所有约束都抽象成 IJudgeType 四元组（从哪取、怎么比、比什么、报错信息），同一个引擎函数求值。字段间的依赖不画图，而是靠 judgeFrom/${} 隐式声明值依赖（由 computed 自动追踪），靠 linkValidateKey 显式声明校验触发依赖。声明在配置里，编译在 computed 里，行为复用 Element Plus 的 validate 体系。
- 默认失焦（blur）触发，trigger 由每条规则的 _trigger 声明，可改成 change。但跨字段联动校验不靠 trigger，而是被依赖字段变化通过 linkValidateKey 主动 validateField 实时触发——这是声明式规则 + 反向事件驱动的组合，保证'改 A 立刻踢 B 重新校验'。
- 改成 change 是声明式的：在规则里写 _trigger: 'change'（普通规则写 trigger: 'change'），引擎在 computed 里把 _trigger 原样透传成 Element Plus 的 trigger，Validator 函数不变。引擎零改动，全靠配置。注意它只控制本字段自身何时校验，跨字段的反向联动仍由 linkValidateKey 即时触发，与 trigger 无关。

**T15｜动态联动 / 条件渲染 / 条件校验怎么表达？**
- **骨架**：靠 schema 里的依赖声明——`visibleWhen`(满足某条件才显示)、`dependencies`(字段间依赖)、联动校验(值变化触发关联字段重算)。引擎监听中央 store，值变即重算依赖链。
- **讲透提示**：能讲清"联动本质是'值变化 → 触发依赖字段的显隐/校验重算'"就稳。
- 三类条件表达能力完全统一：都是 IJudgeType[] 四元组声明（依赖谁、怎么比、比什么、结果是什么），多条件默认 every 聚合。区别只在于挂哪个字段、引擎在哪消费——show/disabled 出布尔做渲染/禁用，placeholder/options 出值做动态联动，rules 里带 judgeType 的编译成 validator 做条件校验。一套 DSL 原语，三套消费场景。

**T16｜嵌套对象、层级表单怎么处理？**
- **骨架**：用**路径寻址**（如 `a.b.c`）定位嵌套字段值；schema 嵌套 `properties` 表达层级；引擎递归渲染 + 路径读写中央 store。
- ⚠️ **你需补**：路径是点号 `a.b` 还是数组索引？复杂联动有没有遇到循环依赖？怎么防的？
- 嵌套对象用 itemKey 点语法直接绑，引擎 lodash.get/set 自动读写深层路径，联动 judgeFrom 同样支持点号。UI 分组用 children 描述，和数据绑定路径正交——分组只管布局，点路径管绑定。仓库 Demo 里 nested.level2 就是两层嵌套的真实例子，三层以上写法完全一样，引擎零改动。

**T17｜8 倍效率、70+ 页面复用，怎么度量出来的？**
- **考察点**：量化是否经得起推敲。
- ⚠️ **你需补**："2 天→2 小时"是历史工时对比还是同类页面平均耗时？70+ 是累计接入页面数？准备一个能自洽的说法。
- 这是同类页面的平均工时对比，不是最好/最差个案。我们抽了 X 个结构相似的表单页（增删改查配置类），迁移前用原生 element-ui 手写平均约 2 人日，接入 DSL 后用 JSON 配置平均约 2 小时，含联调。倍数是均值比的 8 倍左右，不是单点峰值。
- 堆砌HTML和css和表单校验逻辑，需要1天多，再加上接口联调。

**T18｜这套方案和后端怎么对接？schema 谁维护？**
- **骨架**：schema 由前端/配置平台维护，引擎消费；后端只收最终表单值（或按 schema 约定的结构）。可提"配置平台让非研发也能搭表单"的演进方向。
- ⚠️ **你需补**：当时有没有做可视化配置平台？还是纯手写 JSON？这决定你能讲到"配置化"多深。
- 还没有做配置化平台，研发和运行手写JSON。

**T19｜这套方案的局限 / 坑？**
- **骨架**：① 极复杂动态逻辑仍难用声明式全覆盖，需留"自定义渲染/自定义校验"逃生通道；② schema 维护成本高（改 schema 要懂结构）；③ 调试不如手写直观。
- **讲透**：主动讲局限比只讲好处更显老练。
- 这套方案不是银弹。三道边界：① 超动态 UI 必须留自定义组件/slot 逃生通道（我们已内置）；② schema 把复杂度从代码搬到了配置，大表单有维护与 review 成本；③ 函数式递归渲染 + 隐式依赖追踪，调试不如手写直观。我们是用'声明式覆盖标准场景 + 逃生通道兜底非标准场景'来划界的——这比宣称'全配置化'更可持续。