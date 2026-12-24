import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

export const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9100",
  region: "us-east-1",
  // 生产环境缺凭据时报错，不再静默用开发默认口令。用函数形式延迟到真正访问 S3 时才检查，
  // 这样 next build（NODE_ENV=production 但没有运行时变量）不会因此失败。
  credentials: async () => {
    const accessKeyId = process.env.S3_ACCESS_KEY;
    const secretAccessKey = process.env.S3_SECRET_KEY;
    if (process.env.NODE_ENV === "production" && (!accessKeyId || !secretAccessKey)) {
      throw new Error("S3_ACCESS_KEY / S3_SECRET_KEY 未配置");
    }
    return { accessKeyId: accessKeyId ?? "careeros", secretAccessKey: secretAccessKey ?? "careeros_dev" };
  },
  forcePathStyle: true, // MinIO 必需
});

export const BUCKET = process.env.S3_BUCKET ?? "careeros-files";

export async function getObjectBuffer(key: string): Promise<Buffer> {
  const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  const bytes = await res.Body!.transformToByteArray();
  return Buffer.from(bytes);
}
