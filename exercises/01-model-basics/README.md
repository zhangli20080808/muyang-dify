# 第一课：认识大模型应用

目标：识别问题、应用上下文、模型和回答在一次交互中的职责。

运行 `node exercises/01-model-basics/example.mjs`，观察应用如何组合问题与背景。本例只演示数据流，不连接模型，也不会产生费用。

修改 `exercise.mjs` 中的任务和背景，运行 `node exercises/01-model-basics/exercise.mjs`，检查输出是否包含回答所需的上下文。思考：如果背景过期，回答会受什么影响？

对照网页 `/learn` 第一课及 `/development#architecture` 中的实际项目架构。命令输出是模拟请求，并非模型生成结果。
