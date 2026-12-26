# 迹检 · TraceSieve

[Workflow QA demo](https://shn7338.github.io/TraceSieve/replay/) compares planned actions with observed outcomes in an anonymous JSONL test log. Open `replay/index.html` alongside `replay/audit.js` to use it offline. Run `node --test replay/test.cjs` to verify the checker. The demo uses synthetic data. It has no external service integrations.

[直接试用 / Open the checker](https://shn7338.github.io/TraceSieve/) · [离线版 / Save index.html](https://raw.githubusercontent.com/shn7338/TraceSieve/main/index.html) · [公开反馈 / Request a schema](https://github.com/shn7338/TraceSieve/issues/new)

Local, dependency-free preflight for agent trajectory deliveries. Detect missing evidence, duplicate documents, failed reads without explanations, and dangling parent/child references before manual review. Open the HTML locally, pick a JSONL file, then export a content-free CSV. No remote scripts or upload endpoint. The interface is in Chinese. Check codes are stable English identifiers.

## 先试一条有问题的记录

打开网页，点“拦下”。第 4 行有邮箱线索、轮次不足和无效引用。第 5 行的读取标为成功，却没有返回正文。点击“下载样例”可以得到五条自制模拟记录。删除第 4 行里的邮箱也不能修复其余两项。切换到进阶规则，对比各行结果。基础规则预期通过 1、复核 2、拦下 2。

## 输入格式

UTF-8 JSONL，每行一个任务。字段约定属于本工具。按行定位，导出的报告不包含原始 ID、正文、链接和文件名。不要在公开 Issue 里贴数据、身份信息或密钥。

| 字段 | 说明 |
| --- | --- |
| id, task, agent | 唯一字符串编号、任务说明、非空配置对象 |
| messages | role 为 user 和 assistant 配对的 content 文本，工具消息不算对话 |
| calls | 含 tool、input、status、output。失败及部分成功须有 reason |
| doc_id, source | 材料调用的文档编号、URL 或平台名。用 document=true 标明非默认工具的材料 |
| final, refs | 最终文本及可选的材料编号数组 |
| status, reason | success、partial 或 failed，后两种必须说明原因 |

内容先做 Unicode NFKC 及空白归一化。只有成功取得的非空文本计入材料数，重复正文只计一次。来源按首次保留的材料统计。3 轮 / 1 来源或 10 轮 / 3 来源是两套可选规则，材料和体积目标只提示复核。规则灵感来自[公开的检索数据需求](https://www.v2ex.com/t/1266674)，与发布者无隶属关系。数据本身的真实性、来源独立性、授权和完整脱敏仍需人工检查。

## ATIF v2.0 / consolidated trajectories

For [ATIF v2.0](https://atif.harborframework.com/spec/v2.0) consolidated records, the checker groups by session and trajectory. It flags missing child records, broken action references, inconsistent step counts and incomplete foreground spawn evidence. A CHILD warning is a heuristic. A retry need not be a delegated action. A clean report does not establish schema conformance or completeness against missing raw logs. No event streams or v1 input.

## Reproduce

Run with Node.js 22+ from the project folder. No dependency installation required.

    node --test test.mjs
    node build.mjs

For field mapping, share only synthetic field names and the expected behavior in an issue. For ongoing rule changes, regression checks and custom batch integration, request a scope discussion. No live customer data is needed.

AI-assisted development and testing. The example is synthetic. You may use the checker locally for internal evaluation. All other rights reserved.

## Lineage example

Save [cycle.jsonl](cycle.jsonl) and load it into the checker. A valid root appears first. The other two trajectories point at each other. The report should flag lines 4 and 6 with CYCLE. Follow each parent chain in its own session, including components unreachable from the root. A missing session ID gets a separate implicit scope. Use node fixture.mjs to regenerate the example. This is a deliberately inconsistent diagnostic input. For full validation use the official tooling.
