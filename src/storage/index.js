const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const {
  AWS_REGION,
  AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY,
  AWS_S3_BUCKET,
  SUPABASE_BUCKET,
  storageProvider,
} = require('../config');
const { getSupabaseClient } = require('../db');

const LOCAL_UPLOADS_DIR = path.join(process.cwd(), 'uploads');

const s3Client =
  storageProvider === 's3'
    ? new S3Client({
        region: AWS_REGION,
        credentials: {
          accessKeyId: AWS_ACCESS_KEY_ID,
          secretAccessKey: AWS_SECRET_ACCESS_KEY,
        },
      })
    : null;

async function uploadImage(file) {
  if (!file) return { imageUrl: '', imagePath: '' };

  const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
  const fileName = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;

  if (storageProvider === 's3') {
    const objectKey = `items/${fileName}`;
    await s3Client.send(
      new PutObjectCommand({
        Bucket: AWS_S3_BUCKET,
        Key: objectKey,
        Body: file.buffer,
        ContentType: file.mimetype || 'image/jpeg',
      })
    );

    return {
      imageUrl: `https://${AWS_S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${objectKey}`,
      imagePath: objectKey,
    };
  }

  if (storageProvider === 'supabase') {
    const supabase = getSupabaseClient();
    const objectPath = `items/${fileName}`;
    const { error } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(objectPath, file.buffer, {
        contentType: file.mimetype || 'image/jpeg',
        upsert: false,
      });

    if (error) throw error;

    const { data } = supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(objectPath);
    return {
      imageUrl: data.publicUrl,
      imagePath: objectPath,
    };
  }

  fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  const localPath = path.join(LOCAL_UPLOADS_DIR, fileName);
  fs.writeFileSync(localPath, file.buffer);
  return {
    imageUrl: `/uploads/${fileName}`,
    imagePath: fileName,
  };
}

async function deleteImage(imagePath) {
  if (!imagePath) return;

  if (storageProvider === 's3') {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: AWS_S3_BUCKET,
        Key: imagePath,
      })
    );
    return;
  }

  if (storageProvider === 'supabase') {
    const supabase = getSupabaseClient();
    await supabase.storage.from(SUPABASE_BUCKET).remove([imagePath]);
    return;
  }

  const localPath = path.join(LOCAL_UPLOADS_DIR, path.basename(imagePath));
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
}

module.exports = {
  uploadImage,
  deleteImage,
};
