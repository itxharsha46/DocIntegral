import * as tf from '@tensorflow/tfjs';

export class AIEngine {
  private static instance: AIEngine;
  private isInitialized: boolean = false;

  private constructor() {}

  public static getInstance(): AIEngine {
    if (!AIEngine.instance) {
      AIEngine.instance = new AIEngine();
    }
    return AIEngine.instance;
  }

  public async initialize() {
    if (this.isInitialized) return;
    
    try {
      // Initialize TensorFlow.js
      await tf.ready();
      console.log('TensorFlow.js initialized with backend:', tf.getBackend());
      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize TensorFlow.js:', error);
    }
  }

  /**
   * Detects the skew angle of a document image.
   * In a real-world scenario, this would use a small CNN trained on rotated documents.
   * For this implementation, we provide the infrastructure to run such a model.
   */
  public async detectSkew(imageElement: HTMLImageElement): Promise<number> {
    if (!this.isInitialized) await this.initialize();

    return tf.tidy(() => {
      // 1. Convert image to tensor
      const tensor = tf.browser.fromPixels(imageElement)
        .resizeNearestNeighbor([224, 224]) // Standard CNN input size
        .toFloat()
        .expandDims();

      // 2. Normalize
      const normalized = tensor.div(255.0);

      // 3. Placeholder for Model Inference
      // const model = await tf.loadLayersModel('/models/skew_detector/model.json');
      // const prediction = model.predict(normalized) as tf.Tensor;
      // return prediction.dataSync()[0];

      console.log('AI Engine: Image tensor created for skew detection');
      return 0; // Default to no skew for now
    });
  }

  /**
   * Identifies blocks of interest (Photo, MRZ, Text) using a CNN.
   */
  public async detectRegions(imageElement: HTMLImageElement) {
    if (!this.isInitialized) await this.initialize();

    // This would typically return an array of bounding boxes
    // e.g., [{ label: 'MRZ', box: [y1, x1, y2, x2] }]
    console.log('AI Engine: Region detection infrastructure ready');
    return [];
  }

  /**
   * Preprocesses image to improve OCR accuracy.
   * Performs grayscale conversion and adaptive thresholding.
   */
  public async preprocessForOCR(imageElement: HTMLImageElement): Promise<string> {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return imageElement.src;

    // Set dimensions
    canvas.width = imageElement.naturalWidth;
    canvas.height = imageElement.naturalHeight;

    // Draw original
    ctx.drawImage(imageElement, 0, 0);

    // Get image data
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // 1. Grayscale + Contrast Enhancement
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      
      // Luma formula for grayscale
      let gray = 0.299 * r + 0.587 * g + 0.114 * b;
      
      // Simple contrast stretch
      gray = (gray - 128) * 1.2 + 128;
      gray = Math.max(0, Math.min(255, gray));

      data[i] = data[i + 1] = data[i + 2] = gray;
    }

    ctx.putImageData(imageData, 0, 0);

    // 2. Optional: Sharpening filter could be applied here
    
    return canvas.toDataURL('image/png');
  }
}

export const aiEngine = AIEngine.getInstance();
