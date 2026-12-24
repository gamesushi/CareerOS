// 产品功能开关（构建期读取 NEXT_PUBLIC_*，前后端都可用）。
// B 端（企业发岗 / 内推海报 / 组织订阅）暂停投入：默认关闭入口，代码与数据保留。
// 需要恢复时在环境变量里设 NEXT_PUBLIC_ENABLE_EMPLOYER=true 并重新构建。
export const EMPLOYER_ENABLED = process.env.NEXT_PUBLIC_ENABLE_EMPLOYER === "true";
