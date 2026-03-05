import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Shield, 
  Upload, 
  Cpu, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCcw, 
  FileText,
  Zap
} from 'lucide-react';
import { AppStatus, ValidationResult } from './types';
import { identifyAndValidate } from './services/validationEngine';
import { aiEngine } from './services/aiEngine';
import ValidationResultView from './components/ValidationResult';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const App: React.FC = () => {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [result, setResult] = useState<ValidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAiReady, setIsAiReady] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const initAI = async () => {
      await aiEngine.initialize();
      setIsAiReady(true);
    };
    initAI();
  }, []);

  const handleFileSelect = (file: File) => {
    if (!file) return;
    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setStatus(AppStatus.PREVIEW);
  };

  const startValidation = async () => {
    if (!selectedFile) return;
    
    setStatus(AppStatus.PROCESSING);
    setResult(null);
    setError(null);

    try {
      // 1. AI Preprocessing (CNN-based Skew/Region Detection)
      const img = new Image();
      const objectUrl = URL.createObjectURL(selectedFile);
      await new Promise((resolve) => {
        img.onload = resolve;
        img.src = objectUrl;
      });

      // Detect regions and skew using TF.js
      await aiEngine.detectSkew(img);
      await aiEngine.detectRegions(img);

      // 2. Preprocess for better OCR
      const processedImageUrl = await aiEngine.preprocessForOCR(img);

      // 3. Offline OCR: Tesseract.js + Regex Engine
      const { data: { text } } = await (window as any).Tesseract.recognize(processedImageUrl, 'eng', {
        logger: (m: any) => console.log(m),
        errorHandler: (e: any) => console.error(e)
      });
      
      const data = identifyAndValidate(text);
      setResult(data);
      setStatus(AppStatus.RESULT);
      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Verification failed. Please ensure the document is clear.");
      setStatus(AppStatus.IDLE);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(e.type === "dragenter" || e.type === "dragover");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setStatus(AppStatus.IDLE);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-blue-100 selection:text-blue-900">
      {/* Navigation / Header */}
      <nav className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-md border-bottom border-slate-200/60 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white shadow-lg">
              <Shield size={20} strokeWidth={2.5} />
            </div>
            <span className="text-xl font-bold tracking-tight">DocIntegral</span>
            <div className="ml-auto px-3 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-2">
              <div className={cn("w-1.5 h-1.5 rounded-full", isAiReady ? "bg-emerald-500 animate-pulse" : "bg-slate-400")} />
              {isAiReady ? "Neural Engine Active" : "Initializing AI..."}
            </div>
          </div>
        </div>
      </nav>

      <main className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto">
          {/* Hero Section */}
          <div className="text-center mb-12">
            <motion.h1 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-4xl md:text-5xl font-black tracking-tight text-slate-900 mb-4"
            >
              Offline Identity <span className="text-blue-600">Validator.</span>
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-slate-500 text-lg max-w-2xl mx-auto font-medium"
            >
              Secure, stateless, and 100% local. Your documents never leave your device. 
              Supports Indian PAN and Aadhaar cards.
            </motion.p>
          </div>

          {/* Main Card */}
          <div className="bg-white rounded-[40px] shadow-2xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
            <div className="p-8 md:p-12">
              <AnimatePresence mode="wait">
                {status === AppStatus.IDLE && (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "group relative w-full h-[400px] rounded-[32px] border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all duration-500",
                      isDragging ? "border-blue-500 bg-blue-50/50" : "border-slate-200 hover:border-blue-400 hover:bg-slate-50/50"
                    )}
                  >
                    <input type="file" ref={fileInputRef} onChange={onFileChange} className="hidden" accept="image/*" />
                    
                    <div className="w-20 h-20 rounded-3xl bg-white shadow-md border border-slate-100 flex items-center justify-center text-slate-400 group-hover:text-blue-600 group-hover:scale-110 transition-all duration-500 mb-8">
                      <Upload size={32} />
                    </div>
                    
                    <h2 className="text-2xl font-bold text-slate-900 mb-2">Upload Document</h2>
                    <p className="text-slate-500 font-medium">Drag and drop or click to browse</p>
                    
                    <div className="absolute bottom-8 left-0 w-full px-8 flex justify-center gap-4">
                      {['PAN', 'AADHAAR', 'PASSPORT'].map(tag => (
                        <span key={tag} className="px-3 py-1 rounded-full bg-slate-100 text-[10px] font-black text-slate-400 tracking-widest uppercase">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                )}

                {status === AppStatus.PREVIEW && previewUrl && (
                  <motion.div
                    key="preview"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="flex flex-col items-center"
                  >
                    <div className="relative w-full max-w-md aspect-[3/2] rounded-3xl overflow-hidden border border-slate-200 shadow-lg mb-8">
                      <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                      <div className="absolute bottom-4 left-4 right-4 flex justify-between items-center">
                        <span className="text-white text-xs font-bold uppercase tracking-wider">Document Preview</span>
                        <button 
                          onClick={reset}
                          className="p-2 rounded-lg bg-white/20 backdrop-blur-md text-white hover:bg-white/30 transition-all"
                        >
                          <RefreshCcw size={16} />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-2xl font-bold text-slate-900 mb-2">Ready to Validate</h3>
                    <p className="text-slate-500 font-medium mb-8">
                      Please ensure all details are clearly visible.
                    </p>

                    <div className="flex w-full gap-4">
                      <button 
                        onClick={reset}
                        className="flex-1 py-4 rounded-2xl bg-slate-100 text-slate-600 font-bold text-sm hover:bg-slate-200 transition-all active:scale-[0.98]"
                      >
                        Cancel
                      </button>
                      <button 
                        onClick={startValidation}
                        className="flex-[2] py-4 rounded-2xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 transition-all shadow-xl shadow-blue-200 active:scale-[0.98] flex items-center justify-center gap-2"
                      >
                        <Zap size={18} />
                        Validate Now
                      </button>
                    </div>
                  </motion.div>
                )}

                {status === AppStatus.PROCESSING && (
                  <motion.div
                    key="processing"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center py-20"
                  >
                    <div className="relative mb-10">
                      <div className="w-24 h-24 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin" />
                      <div className="absolute inset-0 flex items-center justify-center text-blue-600">
                        <Zap size={24} className="animate-pulse" />
                      </div>
                    </div>
                    <h3 className="text-2xl font-bold text-slate-900 mb-2">Analyzing Identity</h3>
                    <p className="text-slate-500 font-medium">
                      Neural engine extracting data...
                    </p>
                  </motion.div>
                )}

                {status === AppStatus.RESULT && result && (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="w-full"
                  >
                    <div className="flex items-center justify-end mb-4">
                      <button 
                        onClick={reset}
                        className="p-3 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-900 transition-all"
                      >
                        <RefreshCcw size={20} />
                      </button>
                    </div>

                    <ValidationResultView result={result} />
                  </motion.div>
                )}
              </AnimatePresence>

              {error && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-8 p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center gap-4 text-rose-600 font-bold text-sm"
                >
                  <AlertCircle size={20} />
                  <span className="flex-1">{error}</span>
                  <button onClick={reset} className="underline">Retry</button>
                </motion.div>
              )}
            </div>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
            {[
              { icon: Shield, title: "Secure", desc: "End-to-end encrypted processing" },
              { icon: Zap, title: "Fast", desc: "Instant extraction & validation" },
              { icon: FileText, title: "Universal", desc: "Supports all major Indian IDs" }
            ].map((feature, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm"
              >
                <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-900 mb-4">
                  <feature.icon size={20} />
                </div>
                <h4 className="font-bold text-slate-900 mb-1">{feature.title}</h4>
                <p className="text-slate-500 text-sm font-medium leading-relaxed">{feature.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </main>

      <footer className="py-12 border-t border-slate-200/60 bg-white/50">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 text-slate-400 text-sm font-bold uppercase tracking-widest">
            <Shield size={16} />
            DocIntegral v4.0
          </div>
          <div className="flex items-center gap-8 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">
            <span>Privacy Policy</span>
            <span>Terms of Service</span>
            <span>API Documentation</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
