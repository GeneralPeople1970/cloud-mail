# Workers Builds 部署

仓库默认的 mail-worker/wrangler.toml 不包含 D1 与 KV 的资源绑定。Workers Builds 部署时由 deploy:builds 从构建变量生成临时配置，缺少或格式错误时部署会直接失败。

在 Worker 的 Build Variables 中设置以下变量。

| 变量 | 格式 | 用途 |
| --- | --- | --- |
| D1_DATABASE_ID | D1 数据库 UUID | 绑定到 db |
| KV_NAMESPACE_ID | 32 位十六进制 | 绑定到 kv |

填入 Cloudflare 中已存在的资源 ID。不要在构建变量中填写数据库名称、KV namespace 名称或 Cloudflare API token。

构建命令使用 pnpm run deploy:builds，并在 mail-worker 目录运行。脚本读取同目录下的 wrangler.toml，在缺少 D1/KV 绑定声明时追加上述资源 ID，再调用 Wrangler 部署。部署结束后会删除临时配置文件。

若配置文件已经声明 D1 或 KV 绑定，脚本会终止部署，避免构建变量与文件配置同时生效。需要自行维护绑定时，请直接在 wrangler.toml 配置资源，并改用标准 Wrangler 部署命令。
