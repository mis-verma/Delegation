import type { Readable } from 'node:stream'
import { env } from '../config/env.js'

// The off-server copy of backups and photos. Amazon S3 by default; any S3-compatible store (Cloudflare R2,
// Backblaze B2) when AWS_S3_ENDPOINT is set.
export const offsiteConfigured = () => !!(env.AWS_S3_BUCKET && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY)

export interface OffsiteObject {
  Key: string
  Body: Readable
  ContentLength: number
  ContentType?: string
}

export interface OffsiteBucket {
  put: (object: OffsiteObject) => Promise<void>
  close: () => void
}

export const openOffsiteBucket = async (): Promise<OffsiteBucket> => {
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3')
  const endpoint = env.AWS_S3_ENDPOINT || undefined
  const client = new S3Client({
    region: env.AWS_REGION,
    endpoint,
    credentials: { accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY },
    // Other S3-compatible stores reject or mishandle the optional checksums the SDK adds by default.
    ...(endpoint && { requestChecksumCalculation: 'WHEN_REQUIRED' as const }),
  })
  return {
    put: async (object) => {
      await client.send(new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        ...object,
        // R2 and B2 always encrypt at rest and do not accept the S3 encryption header.
        ...(!endpoint && { ServerSideEncryption: 'AES256' as const }),
      }))
    },
    close: () => client.destroy(),
  }
}
