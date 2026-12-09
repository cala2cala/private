我先看一下这个项目的结构和实现，理解它如何描述表单的 JSON DSL。
我来看核心引擎和类型定义，理解 DSL 的数据结构。
核心文件都在。我并行读取类型定义、引擎实现和工具函数。
引擎核心已清楚。再读一下渲染 hook 和 useRemoteConfig，以及 App.vue 看真实复杂表单示例。
这个项目的 DSL 我已经完整看清楚了。下面直接回答 **T12｜JSON DSL 怎么描述一个复杂表单？**——基于本仓库 `vue-config-form-table` 的实际实现。

---

## 核心：一切皆 `IFormCombItem`

复杂表单由一份 `IFormCombItem[]` JSON 数组描述（`src/dsl/types/dsl.ts`），每个节点是统一结构：

```ts
interface IFormCombItem {
  label: string
  itemKey: string          // 数据绑定路径，支持点语法 'nested.level2'
  is: string               // 渲染的组件：el-input / el-select / CommonLink / div...
  show?: boolean | IJudgeType[]        // 显隐联动
  disabled?: boolean | IJudgeType[]    // 禁用联动
  placeholder?: string | IJudgePlaceholderType[]  // 动态占位符
  rules?: any[] | IJudgeRulesType[]    // 校验（静态 || 跨字段）
  options?: any[] | IJudgeTypeOption[] | string   // 静态/动态/远程
  remoteKey?: string       // 远程选项 key
  linkValidateKey?: string[]  // 关联字段验证触发
  children?: IFormCombItem[]  // 递归嵌套
  [key: string]: any       // 透传给组件的任意 props（min/max/type...）
}
```

## 描述「复杂」的 4 个能力

**1. 递归嵌套分组**——`children` + `is: 'div'` 当容器

```ts
{ label:'基础信息', itemKey:'group1', is:'div', children:[ /* 子字段 */ ] }
```
引擎 `FormDslItem.tsx:142` 递归渲染 `children`，支持无限层级分组。

**2. 显隐/禁用联动**——`IJudgeType[]` 条件数组

```ts
show: [{ judgeFrom:'role', judgeType:'=', judgeValue:'admin' }]
```
引擎 `checkBoolean`（`useRenderDsl.ts:172`）默认用 `every` 聚合；支持 `>` `in` `between` `regExp` 等 18 种操作符（`IJudgeOperate` 枚举）。

**3. 动态占位符 / 动态选项 / 跨字段校验**——把「条件 → 取值」写进 DSL

```ts
placeholder: [
  { judgeFrom:'age', judgeType:'>=', judgeValue:18, _placeholder:'成年人内容' },
  { judgeFrom:'age', judgeType:'<',  judgeValue:18, _placeholder:'未成年人内容' }
]
```
`rules` 还能引用其它字段，支持模板占位 `${password}`：
```ts
rules: [{ judgeFrom:'confirm_password', judgeType:'!=', judgeValue:'${password}', _message:'两次密码不一致' }]
```
配合 `linkValidateKey: ['confirm_password']`，改密码会反向触发确认框校验（`FormDslItem.tsx:88`）。

**4. 远程选项 & 业务组件注入**——`options` 传字符串 `remoteKey` 或 `is` 指向自定义组件

```ts
options: 'someRemoteKey'   // useRemoteConfig 拉取
is: 'CommonLink'           // discoverComponents 自动扫描注入
```

## 一个「复杂表单」示例（仓库 `App.vue` 真实配置）

```ts
const formConfig: IFormCombItem[] = [
  { label:'基础信息', itemKey:'group1', is:'div', children:[
    { label:'用户名', itemKey:'username', is:'el-input', rules:[{required:true}] },
    { label:'角色',  itemKey:'role', is:'el-select',
      options:[{label:'管理员',value:'admin'},{label:'用户',value:'user'}] },
    { label:'外部链接', itemKey:'link', is:'CommonLink', href:'https://vuejs.org' }
  ]},
  { label:'动态设置', itemKey:'group2', is:'div', children:[
    { label:'年龄', itemKey:'age', is:'el-input-number', min:0, max:100 },
    { label:'特殊权限', itemKey:'permission', is:'el-switch',
      show:[{judgeFrom:'role',judgeType:'=',judgeValue:'admin'}] },        // 联动显隐
    { label:'动态提示', itemKey:'dynamic_input', is:'el-input',
      placeholder:[{judgeFrom:'age',judgeType:'>=',judgeValue:18,_placeholder:'成年人'}] }
  ]},
  { label:'嵌套测试', itemKey:'ng', is:'div', children:[
    { label:'二级', itemKey:'nested.level2', is:'el-input' }              // 点语法绑定
  ]},
  { label:'关联验证', itemKey:'lg', is:'div', children:[
    { label:'密码', itemKey:'password', is:'el-input', type:'password',
      linkValidateKey:['confirm_password'] },
    { label:'确认密码', itemKey:'confirm_password', is:'el-input',
      rules:[{judgeFrom:'confirm_password',judgeType:'!=',judgeValue:'${password}',_message:'不一致'}] }
  ]}
]
```

## 运行时怎么变成复杂表单
- `FormDsl.vue` 外层包 `el-form`，`v-for` 渲染数组 → 每个 `FormDslItem` 用 `computed`（`FormDslItem.tsx:26`）把 `show/disabled/placeholder/rules/options` **原子化求值**，只依赖自己用到的字段，所以联动是 O(1)。
- 每个 item 把 `itemKey` 作为 `prop` 挂到 `el-form-item`，`modelValue` 走 `lodash.get/set` 支持嵌套路径，任意多余属性（如 `min/max/type`）透传给组件。

---

**一句话总结**：复杂表单 = 一份 `IFormCombItem[]` 树，叶子节点用 `is` 指定组件 + `itemKey` 绑定数据，用 `show/disabled` 描述联动、`placeholder/options/rules` 配条件取值、`children` 做嵌套分组、`linkValidateKey` 做跨字段校验，框架引擎负责把这些声明原子化编译成可响应的 VNode。

需要我帮你写一份覆盖更多边界（多条件 `some`、动态 `options`、远程选项接入）的样例配置吗？


结合这个仓库的实现和面试语境，我给你一套**可直接复述的答题框架**。核心是把"JSON DSL 描述复杂表单"讲成一个**设计权衡 + 落地细节**的故事，而不是背字段。

---

## 一、先给结论（30 秒定调）

> "复杂表单的本质是**结构、数据、逻辑三者解耦**。我们不用 JSX 写死表单，而是用一份 JSON 树（DSL）声明'长什么样、绑哪个字段、什么条件下显隐/禁用/校验'。框架引擎把这份声明原子化编译成响应式 VNode，业务方只改配置就能改表单，复杂联动的响应复杂度从 O(N) 降到 O(1)。"

关键词：**声明式、配置驱动、原子化依赖追踪、引擎业务解耦**。

---

## 二、三层结构讲清楚（配合白板画）

```
配置层 (JSON DSL)  →  IFormCombItem[]
        ↓
引擎层 (FormDsl + FormDslItem)  →  解析 + 生成 VNode
        ↓
数据层 (reactive formState)  +  物料层 (Element Plus + 自定义组件)
```

点出分工：配置描述"是什么"，引擎处理"怎么渲染/怎么联动"，数据层只管值。

---

## 三、复杂表单靠 DSL 的 4 个能力（重点，配例子）

每个能力一句话 + 一个最小例子，别念类型定义：

1. **递归嵌套分组** — `children` + 容器节点，应对多级分组/分区：
   > "一个 item 带 `children` 就变成分组容器，引擎递归渲染，支持无限层级。"

2. **显隐/禁用联动** — 条件数组 `show: [{judgeFrom, judgeType, judgeValue}]`：
   > "角色选 admin 才显示'特殊权限'开关，条件写成数组，引擎默认用 `every` 聚合多条规则。"

3. **动态占位符 / 动态选项 / 跨字段校验** — 把"条件→取值"写进配置：
   > "年龄≥18 时 placeholder 变'成年人内容'；两次密码不一致，用 `judgeValue:'${password}'` 引用别的字段，再配 `linkValidateKey` 反向触发校验。"

4. **远程选项 & 业务组件注入** — `options` 传 `remoteKey` 拉远程，`is` 指向自定义组件（自动扫描发现）：
   > "下拉选项能静态、能动态算、能远程拉；业务组件如 `CommonLink` 不写进引擎，靠自动发现注入，框架和业务彻底解耦。"

---

## 四、性能亮点（面试官最爱追问的点）

> "关键设计是**原子化计算**：每个字段在 `computed` 里只读取自己依赖的字段。用户改一个字段，只有依赖它的组件重算，其它命中缓存不渲染。100 字段输入延迟从 ~50ms 降到 <5ms。另外大配置对象用 `markRaw` 跳过 Proxy 代理，省内存。"

这回答了"为什么不用传统全量 watch 表单"的隐含问题。

---

## 五、反问/收尾留钩子

> "这套方案适合表单多、迭代快的场景。代价是 DSL 表达力有边界——特别动态的 UI（比如运行时拼组件）还是得写自定义组件，所以我们保留了'业务组件自动注入'+ slot 兜底。"

---

## 面试防追问清单（提前准备）

| 可能追问 | 你的回答要点 |
|---|---|
| 为什么不用 el-form 的 `v-for` 直接写？ | 配置可静态化、可后端下发、可复用；联动逻辑从代码下沉到数据 |
| `show` 多条件怎么组合？ | `checkBoolean` 默认 `every`，可切 `some`，数组可嵌套 |
| 跨字段校验原理？ | `linkValidateKey` 改值 emit → 父组件 `validateField` 触发关联项 |
| 嵌套字段怎么绑定？ | `itemKey` 支持点语法，`lodash.get/set` 读写 |
| 和 Formily / 低代码引擎比？ | 更轻、零运行时 schema 编译依赖，主打"配置即代码 + 性能" |
| 缺点？ | DSL 表达能力有限，超复杂交互仍需自定义组件/slot |

---

要不要我帮你把这套回答**压成一个 1 分钟电梯陈述版**（纯口语、能直接背），或者针对某个能力（比如跨字段校验）准备更深的技术细节？


结合本仓库 `FormDsl.vue` + `FormDslItem.tsx` 的真实实现，给你一套能边讲边画的回答。

---

## 一、先定调（30秒）

> "引擎是一条**配置 → 原子化 computed → VNode**的流水线。核心组件就两个：`FormDsl` 是壳（包 `el-form` + 遍历配置），`FormDslItem` 是叶子/容器节点（递归渲染）。难点不在'生成 UI'，而在'用 Vue 的依赖追踪做精准联动'——每个节点用 `computed` 把联动逻辑**下沉到自身**，而不是顶层 watch 全量重算。"

---

## 二、流水线四步（配合画）

**① 入参：三样东西**
- `formConfig: IFormCombItem[]`（JSON 树）
- `formState`（响应式数据，reactive）
- `customComponents`（业务组件表，不传则 `discoverComponents()` 自动扫描）

**② 壳层遍历**（`FormDsl.vue:7`）
```vue
<FormDslItem v-for="item in formConfig" :key="item.itemKey" :item="item" .../>
```
外层只负责包 `el-form` 和把配置拍平遍历，不碰任何联动逻辑。

**③ 节点递归**（`FormDslItem.tsx:138` `renderItem`）
- 有 `children` → 渲染成 `div.dsl-item-group`（分组容器），**递归**对每个 child 再 `h(FormDslItem)`
- 无 children → 渲染 `el-form-item`（label + 校验），里面调 `renderComponent()`

**④ 组件实例化**（`FormDslItem.tsx:79` `renderComponent`）
```ts
const component = props.customComponents[is] || resolveComponent(is)
return h(component, commonProps)
```
- `is` 是组件名：`el-input` 走全局 `resolveComponent`，`CommonLink` 走注入表
- 对 `el-select/el-radio-group/el-checkbox-group` 特殊展开 `options` 成子节点
- `commonProps` 里 `modelValue: get(formState, itemKey)`，`onUpdate:modelValue: set(...)` —— **数据绑定靠 lodash.get/set 支持点语法嵌套**

---

## 三、关键设计：JSON 里的"动态逻辑"怎么编译（面试官必追）

不是把 `show/disabled/rules` 直接塞给组件，而是**在 computed 里先求值成运行时对象**：

```ts
const runtimeItem = computed(() => {        // FormDslItem.tsx:26
  const _show = typeof item.show === 'boolean'
    ? item.show
    : checkBoolean(item.show, formState, true)   // 条件数组 → 布尔
  const _placeholder = Array.isArray(item.placeholder)
    ? getJudgeValue(item.placeholder, formState, '_placeholder', [])
    : item.placeholder                            // 条件数组 → 字符串
  const _rules = item.rules.map(rule =>
    'judgeType' in rule ? { validator:..., trigger } : rule)  // 跨字段校验 → validator
  return { ...item, _show, _disabled, _placeholder, _rules, _options }
})
```

讲清楚三件事：
1. **条件数组 → 具体值**：`show:[{judgeFrom:'role',judgeType:'=',judgeValue:'admin'}]` 经 `checkBoolean`/`judgeRulesHandle` 算出真假，支持 18 种操作符。
2. **跨字段校验编译成 validator**：`judgeValue:'${password}'` 用模板替换引用别的字段，`linkValidateKey` 在 `onUpdate` 里 emit 触发反向校验。
3. **这步在 `computed` 里**：所以 Vue 自动收集依赖——只有 `runtimeItem` 用到的字段变了才重算，**这就是 O(1) 联动的来源**。

---

## 四、一句话收尾 + 防追问

> "所以整体是：壳层遍历 → 节点递归渲染分组/字段 → computed 把 DSL 里的动态逻辑编译成运行时 props → `h()` 生成 VNode。配置是纯数据，引擎是纯函数式渲染，两者解耦。"

| 追问 | 回答要点 |
|---|---|
| 为什么用 `h()` 不用 template？ | 节点类型是动态的（`is` 运行时才知），render function 比动态 component 更灵活，且能统一处理 el-select 等展开 |
| 递归会爆栈吗？ | 表单层级一般 ≤5，无风险；真要深可改迭代 |
| computed 会不会造很多？ | 每个字段一个 computed，正是"原子化"目的——精准追踪、命中缓存不重算 |
| 自定义组件怎么接进来？ | `customComponents` 注入表优先，否则 `discoverComponents()` 扫描目录，引擎零耦合 |
| 嵌套数据绑定？ | `itemKey:'nested.level2'` + `lodash.get/set` |

---

要不要我把这段也压成**1分钟电梯版**，或者把"递归渲染 + computed 依赖追踪"画成一张时序图给你背？

结合本仓库 `useRenderDsl.ts` + `FormDslItem.tsx` 的真实实现，给你一套能讲清"静态校验 + 跨字段联动校验"的回答。

---

## 一、先定调（30秒）

> "校验分两种：**普通校验**直接透传给 `el-form-item` 的 `rules`；**跨字段/条件校验**是我们 DSL 的核心扩展——把一条校验规则写成 `{judgeFrom, judgeType, judgeValue, _message}`，引擎在 `computed` 里把它**编译成一个 validator 函数**，再挂到 Element Plus 的校验机制上。额外用 `linkValidateKey` 解决'改 A 触发 B 重新校验'的反向联动问题。"

---

## 二、静态校验（走 Element Plus 原生）

DSL 里的普通 `rules` 原样透传，`FormDslItem.tsx:157` 直接绑给 `el-form-item`：

```ts
h(resolveComponent('el-form-item'), { label, prop: itemKey, rules: item._rules })
```
```ts
{ required: true, message: '用户名不能为空', trigger: 'blur' }
```
这部分不自己写逻辑，复用 `el-form` 的 `validate()` / `validateField()`。

---

## 三、跨字段校验（DSL 扩展，重点）

**① 规则声明长这样**（`App.vue:176` 两次密码）：
```ts
rules: [{
  judgeFrom: 'confirm_password',   // 从哪个字段取值判断
  judgeType: '!=',                 // 操作符（18 种枚举）
  judgeValue: '${password}',       // 支持 ${} 引用其它字段
  _message: '两次输入密码不一致',
  _trigger: 'blur'
}]
```
带 `judgeType` 字段的 rule，引擎识别为"条件校验"而非普通 rule。

**② 编译成 validator**（`FormDslItem.tsx:40-57`）：
```ts
_rules = item.rules.map(rule => {
  if ('judgeType' in rule) {
    return {
      validator: (r, value, callback) => {
        const isError = judgeRulesHandle(rule, formState)  // 核心判定
        isError ? callback(new Error(rule._message)) : callback()
      },
      trigger: rule._trigger || 'blur'
    }
  }
  return rule
})
```
把 DSL 规则翻译成 Element Plus 认识的 `{validator, trigger}` 结构，**零自研校验器，复用框架机制**。

**③ 判定逻辑**（`useRenderDsl.ts:147` `judgeRulesHandle`）：
```ts
const fromValue = _.get(modelValue, judgeFrom)   // 支持点语法嵌套
let { judgeValue } = rule
if (typeof judgeValue === 'string') judgeValue = replaceData(judgeValue, modelValue) // 解析 ${password}
return judgeHandle(fromValue, judgeType, judgeValue)  // 18 种操作符匹配
```
- `judgeValue:'${password}'` 经 `replaceData` 把 `${password}` 替换成 `formState.password` 当前值
- `judgeHandle` 是 18 个 `case` 的纯函数（equal/in/between/regExp/lengthGt...），返回布尔

---

## 四、反向联动校验（linkValidateKey，亮点）

问题：改 `password` 时，`confirm_password` 的"不一致"校验不会自动重跑。

解决：
1. 在 `password` 上声明 `linkValidateKey: ['confirm_password']`（`App.vue:166`）
2. `onUpdate:modelValue` 里改值后 emit（`FormDslItem.tsx:88`）：
```ts
set(formState, itemKey, val)
if (item.linkValidateKey?.length) emit('link-validate', item.linkValidateKey)
```
3. 父组件 `FormDsl.vue:62` 收到后反向触发：
```ts
const handleLinkValidate = (linkKeys) => {
  linkKeys.forEach(k => formRef.value?.validateField(k).catch(()=>{}))
}
```
> 讲这句："这就是'两次密码一致性'这类场景的关键——**数据流向是双向的，校验触发也要双向**。改 A 主动踢 B 重新校验。"

---

## 五、收尾 + 防追问

> "总结：静态规则透传原生校验；动态/跨字段规则在 computed 里编译成 validator 挂回去；`linkValidateKey` 补上反向联动。整套复用 `el-form` 校验体系，我们只在'规则描述'这层做了 JSON 化扩展。"

| 追问 | 回答要点 |
|---|---|
| 为什么不自己写校验循环？ | 复用 `el-form` 的 `validate`/`validateField`，规则即配置，零自研 |
| 异步/远程校验？ | validator 里可 `await` 接口，当前 `useRemoteConfig` 已留远程选项位，校验同理可扩展 |
| 多个跨字段规则怎么聚合？ | `rules` 是数组，Element Plus 串行跑；`show` 用 `checkBoolean` 的 `every/some` 聚合 |
| 性能？ | validator 在 computed 里按需生成，命中缓存不重算，仅依赖字段变才重跑 |
| `${}` 模板安全吗？ | 仅做字段值替换（`replaceData`/`getJudgeValue`），无 eval，可控 |

---

要不要我把"静态校验 → 编译 validator → linkValidateKey 反向触发"画成一张**时序图**给你背，或者压成 1 分钟电梯版？

你这三个问号是连着的，本质是**"DSL 如何用声明式规则表达字段约束 + 约束之间的依赖关系"**。我按你的三个子问题拆开讲，全部对应该仓库真实代码。

---

## 一、用声明式规则表达字段约束

核心类型就一个 `IJudgeType`（`dsl.ts:28`），四元组描述"一个约束"：

```ts
interface IJudgeType {
  judgeFrom: string      // 去哪个字段取值
  judgeType: IJudgeOperate  // 怎么比（= != > in between regExp lengthGt ... 共18种）
  judgeValue: any        // 比什么（支持 ${field} 引用别的字段）
}
```

不同场景只是给它加语义字段（**同一套结构，不同"后缀"**）：
- 显隐约束 → `show: IJudgeType[]`（加在字段上）
- 禁用约束 → `disabled: IJudgeType[]`
- 占位符约束 → `IJudgePlaceholderType`（多 `_placeholder`）
- 选项约束 → `IJudgeTypeOption`（多 `_options`）
- **校验约束** → `IJudgeRulesType`（多 `_message` / `_trigger`）

> 讲这句："约束不是写函数，而是**写数据**。一个字段的所有约束都是 `IJudgeType[]` 数组，引擎用同一套 `judgeHandle` 纯函数去求值。这就是声明式——约束即配置。"

---

## 二、联动校验的依赖关系怎么表达（关键）

依赖关系**不靠显式画依赖图，而是靠"judgeFrom 指向谁"隐式声明**：

```ts
{ judgeFrom: 'confirm_password', judgeType: '!=',
  judgeValue: '${password}', _message: '两次输入密码不一致' }
```

- `judgeFrom` = 我**依赖**哪个字段（被观察方）
- `judgeValue: '${password}'` = 我**引用**哪个字段的值（被引用方）
- 字段 A 想"反向踢"字段 B 重校验 → 用 `linkValidateKey: ['B']` 显式声明触发目标

**两类依赖：**

1. **被动依赖（值依赖）**：规则里 `judgeFrom` / `${xxx}` 指谁，谁变我就重算。由 `computed` 自动收集——`FormDslItem.tsx:26` 的 `runtimeItem` 在求 `_rules`/`_show` 时 `get(formState, judgeFrom)`，Vue 自然建立"字段 → 节点"的依赖边。所以**依赖图是运行时由响应式系统隐式构建的，无需手写 DAG**。

2. **主动触发（校验联动）**：`linkValidateKey` 解决"改 A 要让 B 的校验重跑"。在 `onUpdate:modelValue` 里 emit（`FormDslItem.tsx:88`）→ 父组件 `validateField(B)`（`FormDslItem.vue` 的 `handleLinkValidate`）。

> 讲这句："依赖关系有两种表达：**值依赖**写在 `judgeFrom`/`${}` 里，引擎靠 `computed` 自动追踪；**校验触发依赖**写在 `linkValidateKey` 里，是显式的'我变了去踢谁'。前者是数据驱动，后者是事件驱动，互补。"

---

## 三、声明式规则怎么变成校验行为（完整链路）

把前面两题串起来，校验的实现就是"声明 → 编译 → 触发"：

1. **声明**：`rules` 数组里，带 `judgeType` 的就是条件校验规则（`App.vue:176`）
2. **编译**：`FormDslItem.tsx:40` 在 `computed` 里把每条规则 `map` 成 Element Plus 的 `{ validator, trigger }`：
   ```ts
   validator: (r, value, callback) => {
     const isError = judgeRulesHandle(rule, formState)  // 调 judgeHandle 求值
     isError ? callback(new Error(rule._message)) : callback()
   }
   ```
3. **求值**：`judgeRulesHandle`（`useRenderDsl.ts:147`）→ `get(formState, judgeFrom)` 取值 → `replaceData` 解析 `${password}` → `judgeHandle` 18 种操作符返回布尔
4. **触发**：绑到 `el-form-item` 的 `rules`，自然参与 `validate()`；跨字段靠 `linkValidateKey` 反向 `validateField`

---

## 四、一句话收尾（可直接背）

> "规则校验是声明式的：所有约束都抽象成 `IJudgeType` 四元组（从哪取、怎么比、比什么、报错信息），同一个引擎函数求值。字段间的依赖不画图，而是靠 `judgeFrom`/`${}` 隐式声明值依赖（由 `computed` 自动追踪），靠 `linkValidateKey` 显式声明校验触发依赖。声明在配置里，编译在 `computed` 里，行为复用 Element Plus 的 `validate` 体系。"

---

## 防追问

| 追问 | 回答要点 |
|---|---|
| 依赖图是静态还是动态？ | 动态，运行时由 Vue 响应式在 `computed` 里收集，改配置即改依赖 |
| 循环依赖怎么办？ | DSL 层不防，但 `computed` 天然防自循环；业务上 `linkValidateKey` 单向即可 |
| 为什么不用 zod/yup？ | 那是代码级 schema，我们要**配置可下发、可后端生成**，所以 JSON 化 |
| 多条规则顺序？ | `rules` 数组顺序即执行顺序，Element Plus 串行跑，命中即停 |
| 异步校验？ | validator 内可 `await`，结构已支持，只是当前 Demo 没接 |

---

要不要我把这三块（声明结构 / 依赖表达 / 编译触发）压成一张**面试白板图**描述，或者合成一段 90 秒连贯陈述？


结合本仓库实现，这个面试问题要分"**谁决定的 trigger**"和"**跨字段怎么触发**"两层答。

---

## 一、trigger 由规则声明决定，不是写死的

DSL 里每条校验规则可带 `_trigger` 字段（`dsl.ts:40`）：

```ts
interface IJudgeRulesType extends IJudgeType {
  _message: string
  _trigger?: string   // 不写默认 'blur'
}
```

编译成 validator 时直接透传（`FormDslItem.tsx:52`）：

```ts
return {
  validator: (...) => {...},
  trigger: (rule as IJudgeRulesType)._trigger || 'blur'
}
```

> 答："**默认失焦（blur）触发**，但 trigger 是每条规则自己声明的（`_trigger`），可以是 `change`/`blur`。普通 Element Plus 的静态规则同理，写 `trigger: 'change'` 就输入即校验。"

---

## 二、静态规则 vs 跨字段规则

| 规则类型 | 触发时机 | 由谁触发 |
|---|---|---|
| 普通 `rules: [{required, trigger}]` | 声明里的 `trigger` | `el-form` 原生 |
| 跨字段 `rules: [{judgeFrom, judgeType, _trigger}]` | 声明里的 `_trigger` | `el-form` 原生（该字段自身失焦/change 时） |
| 反向联动 `linkValidateKey` | **不靠 trigger，靠事件** | 被依赖字段值变化时 `validateField` 强制重跑 |

---

## 三、跨字段校验的关键区别（面试官真正想听的）

`confirm_password` 那条"不一致"规则，它的 `trigger: 'blur'` 只管**自己失焦时**校验自己。但真正的难点是：

> "**改 password 时，confirm_password 不会自己失焦，所以它的校验不会自动跑。**"

这就是 `linkValidateKey` 存在的意义（`FormDslItem.tsx:88` + `FormDsl.vue:62`）：

```ts
// 改 password 时
set(formState, 'password', val)
emit('link-validate', ['confirm_password'])   // 主动踢确认框

// 父组件
formRef.value?.validateField('confirm_password')  // 强制重跑它的校验
```

> 答："所以跨字段校验**不依赖 trigger 时机**，而是被依赖方值一变就即时 `validateField` 触发。等于说，普通校验看 trigger（默认 blur），跨字段联动校验是**实时**的——你改 A，B 立刻重算。"

---

## 四、一句话收尾（可直接背）

> "默认失焦（blur）触发，trigger 由每条规则的 `_trigger` 声明，可改成 change。但跨字段联动校验不靠 trigger，而是被依赖字段变化通过 `linkValidateKey` 主动 `validateField` 实时触发——这是声明式规则 + 反向事件驱动的组合，保证'改 A 立刻踢 B 重新校验'。"

---

| 追问 | 回答要点 |
|---|---|
| 能不能输入即校验？ | 规则写 `_trigger:'change'` 即可，或静态规则 `trigger:'change'` |
| linkValidateKey 会死循环吗？ | 不会，emit 只在 `onUpdate` 里一次，且 `validateField` 不回写值 |
| 一堆字段互相 link 会卡吗？ | 单次更新只触发直接依赖的 `validateField`，O(依赖边数) 非 O(N) |

要不要把"普通 trigger vs linkValidateKey 实时触发"画成对比小图？


结合仓库实现，分"普通规则改成 change"和"跨字段规则改成 change"两种答，本质都是**在 `_trigger` 里声明，编译时透传**。

---

## 一、普通静态规则：trigger 写进 rules 即可

`rules` 数组里的普通对象，原样透传给 `el-form-item`，Element Plus 原生支持 `trigger`：

```ts
{ required: true, message: '用户名不能为空', trigger: 'change' }
```

这条不走 `judgeType` 分支，在 `FormDslItem.tsx:55` 直接 `return rule`，原封不动挂到 `el-form-item` 的 `rules` 上 → 输入即校验。

---

## 二、跨字段 DSL 规则：改 `_trigger` 字段

带 `judgeType` 的条件校验规则，引擎在 `computed` 里编译成 `{validator, trigger}`，**trigger 取自规则的 `_trigger`，默认 `blur`**（`FormDslItem.tsx:52`）：

```ts
// DSL 声明：改成 change
{
  judgeFrom: 'confirm_password',
  judgeType: '!=',
  judgeValue: '${password}',
  _message: '两次输入密码不一致',
  _trigger: 'change'          // ← 改这里
}
```

编译逻辑（`FormDslItem.tsx:40-57`）：

```ts
_rules = item.rules.map(rule => {
  if ('judgeType' in rule) {
    return {
      validator: (r, value, callback) => {
        const isError = judgeRulesHandle(rule, formState)
        isError ? callback(new Error(rule._message)) : callback()
      },
      trigger: rule._trigger || 'blur'   // ← 透传，没写就 blur
    }
  }
  return rule
})
```

> 答："改成 change **不用改引擎代码**，只要 DSL 规则里写 `_trigger: 'change'`。引擎在 `computed` 里把 `_trigger` 透传成 Element Plus 的 `trigger`，validator 函数本身不变——只控制"什么时候跑"，不控制"怎么判"。"

---

## 三、关键点：trigger 只管"本字段何时校验自己"

`_trigger: 'change'` 让 `confirm_password` **在自己输入变化时**立刻校验"不一致"。

但它**管不到反向联动**——改 `password` 时 `confirm_password` 没输入，仍靠 `linkValidateKey` 主动 `validateField` 触发（`FormDslItem.tsx:88` + `FormDsl.vue:62`）。这条路径**不受 trigger 影响，永远是即时触发**。

> 答："两个维度正交：trigger 决定'本字段失焦/输入时校验自己'；`linkValidateKey` 决定'别人改了踢我重校验'。改成 change 只影响前者。"

---

## 四、一句话收尾（可直接背）

> "改成 change 是**声明式**的：在规则里写 `_trigger: 'change'`（普通规则写 `trigger: 'change'`），引擎在 `computed` 里把 `_trigger` 原样透传成 Element Plus 的 `trigger`，Validator 函数不变。引擎零改动，全靠配置。注意它只控制本字段自身何时校验，跨字段的反向联动仍由 `linkValidateKey` 即时触发，与 trigger 无关。"

---

| 追问 | 回答要点 |
|---|---|
| 引擎怎么区分普通规则和 DSL 规则？ | `'judgeType' in rule` 判断，有就编译成 validator，无就透传 |
| 不写 `_trigger` 默认？ | `|| 'blur'`，默认失焦 |
| change 会不会太频繁？ | 每个字段独立 computed，命中缓存不重算，O(1)，频繁也无性能问题 |

要不要我把"blur 默认 / change 声明 / linkValidateKey 实时"三者对比成一张小表配你背？


把这三类「条件能力」一次讲清，它们**共用同一套 `IJudgeType` 四元组**，只是挂在不同字段上、由引擎不同位置消费。

---

## 一、统一底座：所有条件都是 `IJudgeType[]`

无论显隐、禁用、占位符、选项、校验，条件都长这样（`dsl.ts:28`）：

```ts
{ judgeFrom: 'role', judgeType: '=', judgeValue: 'admin' }
```

- `judgeFrom`：依赖哪个字段（值依赖，隐式建边）
- `judgeType`：18 种操作符（`= != > >= in between regExp lengthGt ...`）
- `judgeValue`：比什么，支持 `${field}` 引用别的字段

多条件用数组，默认 `every` 聚合（`checkBoolean` `useRenderDsl.ts:172`，可切 `some`）。

---

## 二、条件渲染（显隐 / 禁用）

挂在 `show` / `disabled` 上，**布尔型**消费（`FormDslItem.tsx:29`）：

```ts
// 只有 role=admin 才显示"特殊权限"
show: [{ judgeFrom: 'role', judgeType: '=', judgeValue: 'admin' }]
// 多条件：年龄>18 且 非黑名单
show: [
  { judgeFrom: 'age', judgeType: '>', judgeValue: 18 },
  { judgeFrom: 'blacklisted', judgeType: '=', judgeValue: false }
]
```

引擎在 `computed` 里 `checkBoolean` 求值成 `_show`，`renderItem` 里 `if (!item._show) return null` 直接不渲染（`FormDslItem.tsx:140`）。禁用同理出 `_disabled` 透传给组件。

> 答："条件渲染 = `show/disabled` 配 `IJudgeType[]`，引擎在 `computed` 里算成布尔，false 直接返回 null 不生成 VNode。"

---

## 三、动态联动（占位符 / 选项 / 值随依赖变）

挂在 `placeholder` / `options` 上，**取值型**消费，结构多一个结果字段：

```ts
// 动态占位符：年龄≥18 显示成年文案（dsl.ts:34 IJudgePlaceholderType）
placeholder: [
  { judgeFrom:'age', judgeType:'>=', judgeValue:18, _placeholder:'成年人内容' },
  { judgeFrom:'age', judgeType:'<',  judgeValue:18, _placeholder:'未成年内容' }
]

// 动态选项：选了 A 类才出现对应子项（dsl.ts:43 IJudgeTypeOption）
options: [
  { judgeFrom:'category', judgeType:'=', judgeValue:'A', _options:[{label:'子项1',value:1}] }
]
```

引擎 `getJudgeValue`（`useRenderDsl.ts:184`）遍历规则，命中第一条就取 `_placeholder` / `_options` 作为结果值，编译进 `runtimeItem`。

> 答："动态联动 = `placeholder/options` 配带 `_placeholder`/`_options` 后缀的 `IJudgeType[]`，引擎取第一条命中的结果值，实现'依赖变 → 展示变'。"

---

## 四、条件校验（跨字段 / 条件成立才校验）

挂在 `rules` 里带 `judgeType` 的规则，**校验型**消费（`dsl.ts:38 IJudgeRulesType`）：

```ts
rules: [
  { required: true, message: '必填', trigger: 'blur' },          // 普通
  { judgeFrom:'confirm_password', judgeType:'!=',
    judgeValue:'${password}', _message:'两次密码不一致', _trigger:'blur' }  // 条件
]
```

引擎 `FormDslItem.tsx:40` 编译成 `{validator, trigger}`，`judgeRulesHandle` 求值：条件成立 → callback 报错，不成立 → 放行。配合 `linkValidateKey` 实现反向触发。

> 答："条件校验 = `rules` 里带 `judgeType` 的规则，编译成 validator，条件成立才报错；用 `${field}` 引用别的字段做跨字段比，用 `linkValidateKey` 做反向实时触发。"

---

## 五、一张表收口（面试可画）

| 能力 | DSL 字段 | 条件结构后缀 | 引擎消费点 | 输出 |
|---|---|---|---|---|
| 条件渲染 | `show` | — | `checkBoolean` → `_show` | 布尔（不渲染） |
| 条件禁用 | `disabled` | — | `checkBoolean` → `_disabled` | 布尔 |
| 动态占位符 | `placeholder` | `_placeholder` | `getJudgeValue` | 字符串 |
| 动态选项 | `options` | `_options` | `getJudgeValue` | 数组 |
| 条件校验 | `rules[]`(带judgeType) | `_message/_trigger` | 编译 validator | 报错/放行 |

---

## 六、一句话收尾（可直接背）

> "三类条件**表达能力完全统一**：都是 `IJudgeType[]` 四元组声明（依赖谁、怎么比、比什么、结果是什么），多条件默认 `every` 聚合。区别只在于**挂哪个字段、引擎在哪消费**——`show/disabled` 出布尔做渲染/禁用，`placeholder/options` 出值做动态联动，`rules` 里带 `judgeType` 的编译成 validator 做条件校验。一套 DSL 原语，三套消费场景。"

---

| 追问 | 回答要点 |
|---|---|
| 为什么不用 JSX 写 if/else？ | 配置可后端下发、可复用、联动逻辑数据化，引擎零改动加场景 |
| 多条件 OR 怎么写？ | `checkBoolean` 第二个参数 `rulesType` 传 `some`，当前 Demo 默认 every |
| 条件依赖链太长？ | 依赖图运行时由 computed 隐式建边，命中缓存不重算，O(依赖边数) |

要不要把这张表 + 统一底座画成一张白板图给你背？