# 模块 08 报表数据来源

管理员总览和明细共用一次 `GET /admin/reports` 响应。日期、统计周期与航线继续使用 `startDate`、`endDate`、`period`、`routeId`；默认周期为 DAY。航线选择列表仍由 `GET /admin/routes` 分页加载。售票员个人业绩仍使用 `GET /staff/reports/me` 的 `totals`，仅带已有日期参数。

| 展示 | 接口字段 | 口径与呈现 |
| --- | --- | --- |
| 汇总 KPI | 管理员 `summary[0]`；售票员 `totals` | 展示实际返回项。常见项为 `soldCount`、`refundCount`、`saleAmount`、`refundAmount`、`changeAmount`、`netIncome`、`grossIncome`。数量以张计，金额以元计。净收入为接口给定的现金流净额。 |
| 净收入趋势 | `incomeTrend[].periodStart`、`netIncome` | 使用接口日、周、月分组，不补日期或样本。允许负净收入。 |
| 每日售票与退票 | `dailySales[].day`、`soldCount`、`refundCount` | 按接口每日桶比较数量。选择周或月调整的是收入趋势；每日销售仍按日。 |
| 航线售票对比 | `routes[].routeName`、`soldCount` | 按接口顺序显示前八项；完整记录和金额见“航线收入”明细。 |
| 航线实收构成 | `routes[].routeName`、`grossIncome` | 环形按接口实收总额绘制。该字段包含售票和正改签差额，没有以净收入占比替代。 |
| 退票原因分布 | `refundReasons[].reason`、`refundCount` | 环形按实际退票记录计数。原退款金额留在明细。 |
| 航线上座率 | `routeOccupancy[].routeName`、`occupancyPct` | 使用后端按班次平均后的百分比。前八项按接口顺序展示，完整记录见明细。 |
| 低上座率 | `occupancy[].occupancyPct`、`lowOccupancy` | 原表格的低于 50% 判定继续用于图标与行高亮，后端标志继续按原列展示。 |
| 完整明细 | `dailySales`、`incomeTrend`、`routes`、`sailings`、`vesselTypes`、`occupancy`、`routeOccupancy`、`timeOccupancy`、`refundReasons`、`refundRate`、`staff` | 原顺序、原行和原字段。保留原表格内部横向滚动，未引入新的明细分页、排名或统计口径。 |

原 Excel 与打印分别调用 `/admin/reports/export` 和 `/admin/reports/print`，继续使用最近成功查询的参数。图表等候真实数据，空序列和零汇总独立呈现；环形总额为零时不绘制等分扇区。筛选失败保留最后一次成功结果并提示接口错误。

数据定义以 [报表 Mapper](../../../backend/sky-server/src/main/resources/mapper/ferry/FerryReportMapper.xml) 与 [报表服务](../../../backend/sky-server/src/main/java/com/sky/ferry/service/impl/FerryReportServiceImpl.java) 为准。展示绑定在 [报表页面](../../Reports.vue) 和 [图表字段配置](../../design-system/reports/report-data.ts)。
