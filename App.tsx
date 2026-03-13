import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Upload, 
  Cpu, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCcw, 
  FileText,
  Zap,
  Lock,
  Key,
  LogOut,
  Database,
  Trash2,
  Plus,
  UserPlus 
} from 'lucide-react';
import { AppStatus, ValidationResult } from './types';
import { 
  identifyAndValidate, loginToBackend, verifyAgainstSecureDatabase, getAuthToken,
  fetchAllSavedIds, deleteSavedId, addNewSavedId, getUserRole, createNewUser 
} from './services/validationEngine';
import { aiEngine } from './services/aiEngine';
import ValidationResultView from './components/ValidationResult';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const App: React.FC = () => {
  // --- AUTHENTICATION STATE ---
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // --- DASHBOARD STATE ---
  const [view, setView] = useState<'scanner' | 'dashboard'>('scanner');
  const [savedIds, setSavedIds] = useState<any[]>([]);
  const [newDocType, setNewDocType] = useState('AADHAAR');
  const [newDocNumber, setNewDocNumber] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  // --- USER MANAGEMENT STATE ---
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('User');
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [userCreationMsg, setUserCreationMsg] = useState('');

  // --- SCANNER STATE ---
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [result, setResult] = useState<ValidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAiReady, setIsAiReady] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Check for existing login token ---
  useEffect(() => {
    if (getAuthToken()) {
      setIsLoggedIn(true);
      setUserRole(getUserRole());
    }
  }, []);

  // --- THE AUTO-LOGOUT LISTENER ---
  useEffect(() => {
    const handleAuthExpired = () => {
      alert("🔒 Your secure session has expired. Please log in again.");
      handleLogout();
    };

    window.addEventListener('auth_expired', handleAuthExpired);
    return () => window.removeEventListener('auth_expired', handleAuthExpired);
  }, []);

  // --- INITIALIZE AI ---
  React.useEffect(() => {
    const initAI = async () => {
      await aiEngine.initialize();
      setIsAiReady(true);
    };
    initAI();
  }, []);

  // --- FETCH DASHBOARD DATA ---
  useEffect(() => {
    if (isLoggedIn && view === 'dashboard') {
      loadDashboardData();
    }
  }, [isLoggedIn, view]);

  const loadDashboardData = async () => {
    const data = await fetchAllSavedIds();
    setSavedIds(data);
  };

  // --- HANDLE USER CREATION ---
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserPassword.trim()) return;
    
    setIsCreatingUser(true);
    setUserCreationMsg('');
    
    const success = await createNewUser(newUserName, newUserPassword, newUserRole);
    if (success) {
      setUserCreationMsg(`✅ Successfully created ${newUserRole}: ${newUserName}`);
      setNewUserName('');
      setNewUserPassword('');
    } else {
      setUserCreationMsg('❌ Failed to create user. Username might already exist.');
    }
    setIsCreatingUser(false);
    
    setTimeout(() => setUserCreationMsg(''), 5000);
  };

  // --- DASHBOARD HANDLERS ---
  const handleAddId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocNumber.trim()) return;
    setIsAdding(true);
    const success = await addNewSavedId(newDocType, newDocNumber);
    if (success) {
      setNewDocNumber('');
      await loadDashboardData(); 
    } else {
      alert("Failed to add ID. It might already exist in the database!");
    }
    setIsAdding(false);
  };

  const handleDeleteId = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this ID? This cannot be undone.")) {
      const success = await deleteSavedId(id);
      if (success) await loadDashboardData(); 
    }
  };

  // --- AUTHENTICATION HANDLERS ---
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError('');
    
    const res = await loginToBackend(username, password);
    if (res.success) {
      setIsLoggedIn(true);
      setUserRole(getUserRole()); 
    } else {
      setLoginError(res.message || 'Invalid credentials');
    }
    setIsLoggingIn(false);
  };

  const handleLogout = () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('user_role');
    setIsLoggedIn(false);
    setView('scanner'); 
    setUserRole(null);
    reset(); 
    setUsername('');
    setPassword('');
  };

  // --- SCANNER HANDLERS ---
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
      const img = new Image();
      const objectUrl = URL.createObjectURL(selectedFile);
      await new Promise((resolve) => {
        img.onload = resolve;
        img.src = objectUrl;
      });

      await aiEngine.detectSkew(img);
      await aiEngine.detectRegions(img);
      const processedImageUrl = await aiEngine.preprocessForOCR(img);

      const { data: { text } } = await (window as any).Tesseract.recognize(processedImageUrl, 'eng', {
        logger: (m: any) => console.log(m),
        errorHandler: (e: any) => console.error(e)
      });
      
      const data = identifyAndValidate(text);

      if (data.isValid && data.extractedId) {
          const dbResult = await verifyAgainstSecureDatabase(data.docType, data.extractedId);

          if (dbResult.isValid) {
              data.message = `${data.message} ✅ Officially verified in secure database.`;
          } else {
              data.isValid = false;
              data.status = 'error'; 
              data.message = `FAKE OR UNREGISTERED ID DETECTED! Found visually, but missing from secure database.`;
          }
      }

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

  // --- THE GATEKEEPER (LOGIN SCREEN) ---
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
          <div className="absolute top-[-15%] right-[-10%] w-[60%] h-[60%] bg-blue-200/30 blur-[150px] rounded-full animate-float" />
          <div className="absolute bottom-[-15%] left-[-10%] w-[50%] h-[50%] bg-emerald-100/30 blur-[120px] rounded-full animate-float" style={{ animationDelay: '-3s' }} />
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-md w-full relative z-10">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-100">
              <Shield size={32} />
            </div>
            <h1 className="text-3xl font-black text-slate-900 mb-2 tracking-tight">DocIntegral Auth</h1>
            <p className="text-slate-500 font-medium">Secure access to the validation engine.</p>
          </div>

          <div className="bg-white/80 backdrop-blur-xl p-8 rounded-[32px] shadow-2xl shadow-slate-200/50 border border-slate-100">
            <form onSubmit={handleLogin} className="flex flex-col gap-5">
              <div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                    <Lock size={18} />
                  </div>
                  <input 
                    type="text" value={username} onChange={e => setUsername(e.target.value)} 
                    className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                    placeholder="Admin Username" required 
                  />
                </div>
              </div>
              <div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                    <Key size={18} />
                  </div>
                  <input 
                    type="password" value={password} onChange={e => setPassword(e.target.value)} 
                    className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                    placeholder="Password" required 
                  />
                </div>
              </div>

              {loginError && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-3 bg-rose-50 text-rose-600 rounded-xl text-sm font-bold flex items-center gap-2">
                  <AlertCircle size={16} /> {loginError}
                </motion.div>
              )}

              <button 
                type="submit" disabled={isLoggingIn}
                className="w-full py-4 mt-2 rounded-2xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 disabled:bg-blue-400 transition-all shadow-xl shadow-blue-200 active:scale-[0.98] flex items-center justify-center gap-2"
              >
                {isLoggingIn ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Authenticate'}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-blue-100 selection:text-blue-900 relative overflow-x-hidden">
      
      {/* Decorative Background Elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-15%] right-[-10%] w-[60%] h-[60%] bg-blue-200/30 blur-[150px] rounded-full animate-float" />
        <div className="absolute bottom-[-15%] left-[-10%] w-[50%] h-[50%] bg-emerald-100/30 blur-[120px] rounded-full animate-float" style={{ animationDelay: '-3s' }} />
        <div className="absolute top-[20%] left-[10%] w-[30%] h-[30%] bg-indigo-100/20 blur-[100px] rounded-full animate-float" style={{ animationDelay: '-1.5s' }} />
      </div>

      {/* Navigation / Header */}
      <nav className="fixed top-0 w-full z-50 bg-white/70 backdrop-blur-xl border-b border-slate-200/40 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 bg-slate-900 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-slate-200 ring-4 ring-slate-50">
              <Shield size={22} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-black tracking-tight leading-none">DocIntegral</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Identity Shield</span>
            </div>
          </div>
          
          <div className="hidden md:flex items-center gap-4">
          {/* VIEW TOGGLE (SECURE MODE) */}
            {userRole?.toLowerCase() === 'admin' && (
              <button 
                onClick={() => setView(view === 'scanner' ? 'dashboard' : 'scanner')}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all shadow-sm"
              >
                {view === 'scanner' ? <><Database size={14} /> ADMIN DASHBOARD</> : <><Shield size={14} /> VALIDATION ENGINE</>}
              </button>
            )}
            {/* LOGOUT BUTTON */}
            <button 
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-600 transition-all"
            >
              <LogOut size={14} /> LOGOUT
            </button>
            
            <div className="flex items-center gap-2 px-4 py-2 bg-slate-50/80 border border-slate-200/50 rounded-2xl">
              <div className={cn("w-2 h-2 rounded-full", isAiReady ? "bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-slate-300")} />
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                {isAiReady ? "Neural Engine Active" : "Initializing AI..."}
              </span>
            </div>
          </div>
        </div>
      </nav>

      <main className="relative z-10 pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto">
          
          {/* CONDITIONAL RENDERING */}
          {view === 'dashboard' ? (
            
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-3xl font-black text-slate-900 tracking-tight">Admin Dashboard</h2>
                  <p className="text-slate-500 font-medium mt-1">Manage users and officially verified government IDs.</p>
                </div>
              </div>

              {/* ACCESS CONTROL */}
              <div className="bg-white p-6 rounded-[24px] border border-slate-200 shadow-sm mb-8">
                <div className="mb-4">
                  <h3 className="text-lg font-black text-slate-900">Access Control</h3>
                  <p className="text-xs text-slate-500 font-medium">Create new administrators or standard users.</p>
                </div>
                <form onSubmit={handleCreateUser} className="flex flex-col md:flex-row gap-4 items-end">
                  <div className="flex-1 w-full">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Account Role</label>
                    <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500">
                      <option value="User">Standard User (Scanner Only)</option>
                      <option value="Admin">Administrator (Full Access)</option>
                    </select>
                  </div>
                  <div className="flex-1 w-full">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Username</label>
                    <input type="text" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} placeholder="New username..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500" required />
                  </div>
                  <div className="flex-1 w-full">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Password</label>
                    <input type="password" value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} placeholder="Secure password..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500" required />
                  </div>
                  <button type="submit" disabled={isCreatingUser || !newUserName || !newUserPassword} className="w-full md:w-auto px-6 py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold rounded-xl transition-all shadow-lg shadow-slate-200 flex items-center justify-center gap-2">
                    <UserPlus size={18} /> {isCreatingUser ? 'Creating...' : 'Create User'}
                  </button>
                </form>

                {userCreationMsg && (
                  <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className={cn("mt-4 p-3 rounded-xl text-sm font-bold flex items-center gap-2", userCreationMsg.includes('✅') ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600")}>
                    {userCreationMsg}
                  </motion.div>
                )}
              </div>

              {/* ADD NEW ID FORM */}
              <div className="bg-white p-6 rounded-[24px] border border-slate-200 shadow-sm mb-8 flex flex-col md:flex-row gap-4 items-end">
                <div className="flex-1 w-full">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Document Type</label>
                  <select value={newDocType} onChange={(e) => setNewDocType(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500">
                    <option value="AADHAAR">Aadhaar Card</option>
                    <option value="PAN">PAN Card</option>
                    <option value="VOTER_ID">Voter ID</option>
                    <option value="PASSPORT">Passport</option>
                  </select>
                </div>
                <div className="flex-[2] w-full">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Document Number</label>
                  <input type="text" value={newDocNumber} onChange={(e) => setNewDocNumber(e.target.value)} placeholder="Enter exact ID number..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
                </div>
                <button onClick={handleAddId} disabled={isAdding || !newDocNumber} className="w-full md:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2">
                  <Plus size={18} /> {isAdding ? 'Adding...' : 'Add Record'}
                </button>
              </div>

              {/* SECURE DATABASE TABLE */}
              <div className="bg-white rounded-[24px] border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="p-4 pl-6">ID Type</th>
                      <th className="p-4">Secure Number</th>
                      <th className="p-4 text-right pr-6">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {savedIds.length === 0 ? (
                      <tr><td colSpan={3} className="p-8 text-center text-slate-400 font-medium">No IDs found in the secure database.</td></tr>
                    ) : (
                      savedIds.map((record) => (
                        <tr key={record.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-4 pl-6 font-bold text-slate-700">
                            <span className="px-3 py-1 bg-slate-100 text-[10px] rounded-lg tracking-widest">{record.documentType}</span>
                          </td>
                          <td className="p-4 font-mono font-bold text-slate-900">{record.documentNumber}</td>
                          <td className="p-4 text-right pr-6">
                            <button onClick={() => handleDeleteId(record.id)} className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                              <Trash2 size={18} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>

          ) : (

            /* --- SCANNER UI --- */
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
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
                  Supports Indian PAN, Aadhaar, Voter ID, and Passport.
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
                        
                        <div className="absolute bottom-8 left-0 w-full px-8 flex justify-center gap-4 flex-wrap">
                          {['PAN', 'AADHAAR', 'PASSPORT', 'VOTER ID'].map(tag => (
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
                        <div className="relative mb-12">
                          <div className="w-28 h-28 border-[6px] border-slate-100 border-t-blue-600 rounded-full animate-spin" />
                          <div className="absolute inset-0 flex items-center justify-center text-blue-600">
                            <motion.div
                              animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                              transition={{ repeat: Infinity, duration: 2 }}
                            >
                              <Cpu size={32} />
                            </motion.div>
                          </div>
                          
                          {/* Scanning Beam Effect */}
                          <div className="absolute -inset-4 border border-blue-100 rounded-[40px] overflow-hidden pointer-events-none">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent animate-scan" />
                          </div>
                        </div>
                        <h3 className="text-2xl font-black text-slate-900 mb-2">Analyzing Identity</h3>
                        <p className="text-slate-500 font-medium max-w-xs text-center">
                          Our neural engine is extracting and validating document patterns locally.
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
                  { icon: Shield, title: "100% Private", desc: "Documents never leave your browser. Processing is purely local.", color: "bg-blue-50 text-blue-600" },
                  { icon: Zap, title: "Instant Verification", desc: "Real-time pattern matching and OCR extraction.", color: "bg-emerald-50 text-emerald-600" },
                  { icon: FileText, title: "Multi-ID Support", desc: "Supports Indian PAN, Aadhaar, Voter ID, and Passport.", color: "bg-purple-50 text-purple-600" }
                ].map((feature, i) => (
                  <motion.div 
                    key={i}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.2 + i * 0.1 }}
                    whileHover={{ y: -5 }}
                    className="bg-white p-8 rounded-[32px] border border-slate-100 shadow-sm hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-300"
                  >
                    <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center mb-6", feature.color)}>
                      <feature.icon size={24} />
                    </div>
                    <h4 className="font-black text-slate-900 mb-2">{feature.title}</h4>
                    <p className="text-slate-500 text-sm font-medium leading-relaxed">{feature.desc}</p>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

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