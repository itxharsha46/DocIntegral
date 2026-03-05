# DocIntegral - Offline Identity Validator

DocIntegral is a high-security, privacy-first identity validation platform designed for environments where documents must be verified without any external data transmission. 

## 🛡️ Privacy & Security
- **100% Local Processing**: All OCR and validation logic runs entirely in the browser. No data is ever sent to a server.
- **No Cloud Dependencies**: Does not use Gemini, OpenAI, or any third-party cloud APIs for document analysis.
- **Stateless Architecture**: No data is persisted. Once the browser tab is closed, all session data is purged.

## 🧠 Technology Stack
- **React 18 + Vite**: For a fast, responsive, and modern user interface.
- **Tesseract.js**: For client-side Optical Character Recognition (OCR).
- **TensorFlow.js**: Powering the "Neural Engine" for document skew detection and region of interest (ROI) identification.
- **Tailwind CSS**: For a clean, professional, and accessible design.
- **Framer Motion**: For smooth, high-fidelity UI transitions.

## 📋 Supported Documents
- **Aadhaar Card**: Validates 12-digit UID using the **Verhoeff Algorithm** and official keyword detection.
- **PAN Card**: Validates the 10-digit alphanumeric pattern and official Income Tax Department markers.
- **Indian Passport**: Parses the **Machine Readable Zone (MRZ)** for high-confidence data extraction.
- **Voter ID**: Validates EPIC identification formats and Election Commission markers.

## ✨ Key Features
- **Big Board Validation**: Instant, high-impact visual confirmation of document validity.
- **Manual Validation Workflow**: Upload, preview, and then trigger validation manually to ensure image quality.
- **Advanced Name Filtering**: Heuristic-based name extraction that intelligently filters out headers, relation lines (S/O, D/O), and OCR noise.
- **Skew Correction**: Automatic detection of document orientation to improve OCR accuracy.

## 🚀 Getting Started

### Installation
```bash
npm install
```

### Development
```bash
npm run dev
```

### Production Build
```bash
npm run build
```

## ⚖️ License
This project is intended for secure internal identity verification workflows.
