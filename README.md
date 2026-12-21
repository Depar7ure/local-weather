# 随身天气（local-weather）

一个在手机 dsh-go 里使用、同时可安装到 Windows DSH Desktop 的天气插件。它在手机上提供原生面板，在 DSH 中注册 `weather_query` 工具；核心模块不依赖 Android、UI 或外部 npm 包，后续可以直接包成 MCP 服务。

## 功能

- 手机原生「随身天气」面板：输入城市名搜索，选择地点后查看当前气温、体感、湿度、风、降水、气压、能见度、紫外线和未来 3 天预报。
- 数据源可切换：
  - **Open-Meteo**：免密钥，默认启用，适合先开箱即用。
  - **和风天气**：在手机「天气数据源」面板里填写自己的 API Host 和凭据。
- 和风天气支持两种认证：
  - **JWT（推荐）**：插件在本机生成 Ed25519 密钥对，私钥留在本机，公钥复制后粘贴到和风天气控制台。只填公开的 API Host、`kid`、`sub`、`iss`。
  - **API KEY**：输入框会明文显示输入的 KEY，保存后界面只显示“已保存”；官方已宣布自 2027 年起逐步限制 API KEY 每日请求量。
- 工具 `weather_query` 在已安装工具的 DSH 主机上可用（包括 Windows DSH Desktop）。可以传城市名或经纬度、选择 provider、天数、语言。
- 预留 MCP 适配层 `./mcp`：导出工具定义和 handler 工厂，但**当前没有启动任何 MCP server**。

## 手机安装和打开

当前手机本机引擎（`dsh-go` profile `web`）：

```bash
dsh plugin --profile web add /root/.dsh/dsh-go/plugins/local-weather
```

安装后在输入框上方点「天气」胶囊，或者进入对话的插件面板打开「随身天气」。

首次使用：

1. 打开「随身天气」，在「搜索城市」输入城市名并搜索。
2. 点搜索结果里的城市；面板会查询当前天气和未来 3 天预报。
3. 要换数据源或配置和风天气，点「数据源」，或者打开「天气数据源」面板。

## 和风天气设置步骤

1. 在 [和风天气控制台](https://console.qweather.com/) 创建项目。
2. 在插件里进入「天气数据源」：
   - 点「生成新密钥」，确认后复制显示出来的公钥（PEM 文本）。
   - 切到和风控制台的项目 → 添加凭据 → JWT，把公钥完整粘贴进去（**只粘贴公钥，不要粘贴私钥**）。
   - 记下凭据 ID（`kid`）、项目 ID（`sub`）、开发者 ID（`iss`）以及控制台设置页的 API Host。
3. 回到插件，在「和风天气凭据」表单填写 API Host、认证方式、`kid`、`sub`、`iss`，保存。
4. 点「检查连接」。检查会请求一次和风城市搜索和天气，成功后提示连接正常。
5. 点「和风天气」按钮把当前数据源切换到和风天气，再返回天气预报面板。

说明：

- 旧的公共地址 `api.qweather.com`、`devapi.qweather.com`、`geoapi.qweather.com` 和 `/v7` 接口已过时；插件使用新接口：`/geo/v2/city/lookup`、`/weather/v1/current/{lat}/{lon}`、`/weather/v1/daily/{lat}/{lon}`。
- API Host 必须是控制台分配给你的独立域名（形如 `abcxyz.qweatherapi.com`）。
- 数据归因会显示在面板和工具输出里；在正式产品中使用 Open-Meteo 或和风数据时请保留归因信息。
- 全球预报经纬度最多两位小数；中国大陆定位坐标通常需要 GCJ-02，境外使用 WGS-84。插件在切换数据源时会优先按城市名重新解析地点。
- 和风天气按量计费，天气和基础服务每月前 50,000 次请求免费（以控制台为准）。

## 凭据和配置存在哪里

非敏感设置（当前数据源、城市、API Host、`kid`/`sub`/`iss`、公钥）保存在：

```text
<DSH_HOME 或 ~/.dsh>/weather-plugin/state.json
```

可用 `DSH_WEATHER_STATE_DIR` 覆盖目录。

私钥与 API KEY：

- 如果运行环境提供 `credentials` 服务，会保存为 `local-weather/qweather` 凭据记录，不写进状态文件。
- 否则退回到同目录的 `secrets.json`（POSIX 下权限 0600）；Windows 上位于当前用户目录下。

界面和工具输出永远不会返回私钥或 API KEY 的值。

## Windows DSH Desktop 0.3.0-rc.4

同一份包即可用于 DSH Desktop（`engines.dsh` 为 `>=0.3.0-rc.2 <0.4.0-0`）。Windows 上没有 `dshGo` 原生桥，因此仍注册标准 DSH 工具 `weather_query`，并由新增的桌面适配层把现有核心接到左侧栏天气页面。

### 桌面适配层（不修改 lib/core）

- 左侧栏新增「天气」入口（英文界面为 Weather），点击后在中央主区域打开随身天气页面。
- `desktop.js` 是新的 Host 侧适配模块：通过同源的 `/api/local-weather/*` 路由调用原有 `createWeatherService()`（状态/天气/搜索/地点、设置、数据源切换、密钥对生成、API KEY、连接测试与清除），路由要求已认证的页面。它只返回界面需要的公开状态和凭据是否已保存的布尔标记，不返回 API KEY、私钥或其他敏感字段。
- `client.js` 是新的 Client 模块：注册 `sidebar.panellist` 与 `main` 槽位，使用 DSH 的 `--dsw-alias-*` 主题变量和中英文界面，不导入任何 DSH Client 内部组件。
- 桌面页面与 `weather_query` 共用 `weather-plugin/state.json`；在页面中选择的城市会成为 `weather_query` 未指定地点时的默认城市。
- 页面提供当前实况、体感、湿度、风、阵风、降水、气压、未来三天预报、刷新、城市搜索与经纬度查询。常用城市按钮内置坐标，不依赖地理编码接口；Open-Meteo 地理编码域名暂时不可达时仍可直接查看常用城市天气。
- 天气页面右上角的「数据源」按钮打开可视化设置页：可切换 Open-Meteo / 和风天气，填写 API Host，选择 JWT（推荐）或 API KEY 认证。JWT 模式可在界面生成 Ed25519 密钥对、查看并复制公钥 PEM、填写 `kid` / `sub` / `iss`；API KEY 以密码掩码输入且保存后不回显；还提供「检查连接」和带二次确认的「清除和风凭据」。
- API KEY 与 JWT 私钥只写入 `credentials` 服务（不可用时回退原有本机密钥文件），状态 JSON 只保存非敏感字段；桌面界面与 `weather_query` 立即共用更新后的数据源配置。环境变量仍可覆盖对应设置，适合高级配置或自动化场景。
- 原始 `lib/index.js`、`lib/core/*`、`lib/mcp.js` 和手机 dsh-go 的注册保持原样。

在 DSH Desktop 的插件页面添加这个本地插件目录（或复制整个 `local-weather` 目录到 Windows 后安装）。修改适配层后，在插件管理器中先停用再启用 `local-weather` 这个 bundle 即可触发重载，无需重启整个应用。工具与页面默认使用 Open-Meteo，无需任何配置。

除桌面界面的可视化配置外，在 Windows 上也可通过环境变量配置（重启 DSH Desktop 后生效）：

```text
WEATHER_PROVIDER=qweather
QWEATHER_API_HOST=你的API Host
QWEATHER_AUTH_TYPE=jwt
QWEATHER_KEY_ID=凭据ID
QWEATHER_PROJECT_ID=项目ID
QWEATHER_DEVELOPER_ID=Q开头的开发者ID
QWEATHER_PRIVATE_KEY_PATH=C:\Users\你\.dsh\weather-plugin\ed25519-private.pem
```

也可以只设置 `QWEATHER_API_KEY` 并把 `QWEATHER_AUTH_TYPE` 设为 `apikey`。私钥/KEY 也可以放在 `%USERPROFILE%\.dsh\weather-plugin\secrets.json`；更推荐使用凭据服务或环境变量。

> 当前开发机的 DSH 版本是 `0.3.0-rc.2`，已在本机验证工具注册和原生面板加载；Windows / `0.3.0-rc.4` 没有在真实 Windows 上运行验证。代码只使用 Node 内置模块、`node:path` 和跨平台目录解析，不依赖 shell 或 Android 专属接口。

## 工具调用

`weather_query` 参数：

- `location`：城市名（可省略，如果提供经纬度或已选择城市）
- `latitude` / `longitude`：经纬度
- `provider`：`open-meteo` 或 `qweather`
- `days`：1–7，默认 3
- `language`：`zh` 或 `en`

示例（由 Agent 根据自然语言调用）：

```text
weather_query { "location": "北京", "days": 3, "language": "zh" }
weather_query { "latitude": 39.92, "longitude": 116.41, "provider": "open-meteo" }
```

## 预留 MCP 服务基础

`lib/mcp.js` 导出：

```js
import { WEATHER_MCP_TOOLS, createWeatherMcpHandlers } from 'local-weather/mcp';
```

- `WEATHER_MCP_TOOLS`：MCP 工具的 JSON Schema 描述（`weather_get`、`weather_search_locations`、`weather_status`）。
- `createWeatherMcpHandlers(service)`：与工具同名的处理函数，底层复用同一套 `createWeatherService({ env })`。

以后接 MCP 时只需要写一个 stdio/HTTP transport，把它与 `createWeatherMcpHandlers` 连接起来；现在不会启动后台服务，也不会监听端口。

## 本地测试

```bash
cd /root/.dsh/dsh-go/plugins/local-weather
node --test test/core.test.mjs
node /root/.dsh/skills/dsh-go-plugin/kit/bin/check.mjs . --load
```

测试覆盖：

- Open-Meteo 城市搜索、保存地点、天气查询、供应商切换
- 和风天气 JWT 生成与 Ed25519 验签、API Host、`kid/sub/iss`、gzip JSON 响应
- 和风 API KEY 请求头
- 状态文件和凭据脱敏
- MCP handler 契约
- 原生插件 manifest、面板视图、动作、数据推送（通过 `check.mjs --load` 和测试宿主）
