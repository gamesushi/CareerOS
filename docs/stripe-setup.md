# uCareerOS × Stripe 接入说明（C 端月卡 / 季卡）

> B 端组织订阅已下线。现在只有求职者的月卡（30 天）和季卡（90 天），一次性付款，不自动续费。

## 1. 环境变量

| 变量 | 说明 |
|---|---|
| `STRIPE_SECRET_KEY` | 服务端密钥。生产建议用受限密钥（`rk_live_`），权限见下 |
| `STRIPE_WEBHOOK_SECRET` | Webhook 签名密钥（`whsec_`） |
| `APP_BASE_URL` | 站点对外地址，用于拼付款成功 / 取消的回跳链接 |

受限密钥需要的权限：Checkout Sessions 写入；Prices、Products 读取。

## 2. 在 Stripe 建价格

价格不写在代码或环境变量里，代码按 **lookup_key** 查。给每个 Price 设下面的 lookup_key：

| lookup_key | 金额 |
|---|---|
| `pass_month_cny` / `pass_month_usd` / `pass_month_jpy` | ¥39 / $9.99 / ¥1,480 |
| `pass_quarter_cny` / `pass_quarter_usd` / `pass_quarter_jpy` | ¥89 / $24.99 / ¥3,980 |

改价：在 Stripe 后台新建 Price，把同名 lookup_key 转过去（勾选 transfer lookup key），代码不用动。

币种按界面语言选：中文用 CNY，日文用 JPY，其他用 USD。支付宝、微信支付要在 Stripe 后台 Settings → Payment methods 里开通。

## 3. Webhook

端点：`https://<域名>/api/stripe/webhook`。需要的事件：

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`

付款成功后：`users.pass_until` 在原有效期上顺延 30 / 90 天，额度补满到 40 万；`pass_purchases` 记一条（`stripe_session_id` 唯一，重复投递只发一次）。

## 4. 本地联调

```bash
brew install stripe/stripe-cli/stripe
stripe login
stripe sandboxes create "careeros-dev"      # 用沙盒，不要在正式账户里测
stripe listen --forward-to http://127.0.0.1:3000/api/stripe/webhook
# 输出里的 whsec_... 填到本地 .env 的 STRIPE_WEBHOOK_SECRET
```

测试卡：`4242 4242 4242 4242`，任意未来有效期、任意 CVC。

## 5. 数据库

迁移 `20261224010000_c_pass` 新增 `users.pass_until`、`users.pass_plan` 和表 `pass_purchases`。

## 6. 已知缺口

- 退款不会自动收回月卡权益，目前需要在后台手工处理。
