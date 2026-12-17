
const { v2: cloudinary } = require('cloudinary');
const env = require('../config/env');
const { ApiError } = require('../utils/helpers');

const isConfigured = () =>
  Boolean(
    env.cloudinary.cloudName &&
    env.cloudinary.apiKey &&
    env.cloudinary.apiSecret
  );

if (isConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

/**
 * Upload an in-memory image buffer to Cloudinary.
 * Resolves with the secure URL and public ID.
 */
function uploadBuffer(buffer, folder = 'circulo') {
  if (!isConfigured()) {
    throw new ApiError(
      503,
      'Image uploads are not configured. Set the CLOUDINARY_* variables in backend/.env'
    );
  }

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'Invalid or empty image buffer');
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [
          {
            width: 1400,
            crop: 'limit',
            quality: 'auto',
          },
        ],
      },
      (err, result) => {
        if (err) {
          console.error('Cloudinary upload error:', err);
          return reject(
            new ApiError(502, err.message || 'Image upload failed')
          );
        }

        if (!result || !result.secure_url) {
          console.error('Cloudinary returned an invalid upload result:', result);
          return reject(
            new ApiError(502, 'Cloudinary returned no valid upload result')
          );
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.on('error', (err) => {
      console.error('Cloudinary upload stream error:', err);
      reject(new ApiError(502, err.message || 'Image upload stream failed'));
    });

    stream.end(buffer);
  });
}

module.exports = {
  uploadBuffer,
  isConfigured,
};
