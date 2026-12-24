// 落地页共享类型。t 为服务端翻译函数（由 page.tsx 注入）。

export type TFn = (key: string, params?: Record<string, string | number>) => string;
