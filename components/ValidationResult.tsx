
import React from 'react';
import { ValidationResult as ResultType, PANDetails, AadhaarDetails } from '../types';

interface Props {
  result: ResultType;
}

const ValidationResult: React.FC<Props> = ({ result }) => {
  const { status, extractedData, message, docType } = result;
  
  const isValid = status === 'valid';
  const isWarning = status === 'warning';

  if (!extractedData) return null;

  const isPan = docType === 'PAN';
  const isAadhaar = docType === 'AADHAAR';
  const isPassport = docType === 'PASSPORT';
  const isVoter = docType === 'VOTER_ID';

  const formatAadhaar = (uid: string) => {
    return uid.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3');
  };

  const getIDLabel = () => {
    if (isPan) return 'Permanent Account Number';
    if (isAadhaar) return 'Aadhaar UID Number';
    if (isPassport) return 'Passport Number';
    if (isVoter) return 'Voter ID Number';
    return 'ID Number';
  };

  const getIDValue = () => {
    if (isPan) return (extractedData as any).panNumber;
    if (isAadhaar) return formatAadhaar((extractedData as any).uidNumber || '');
    if (isPassport) return (extractedData as any).passportNumber;
    if (isVoter) return (extractedData as any).voterIdNumber;
    return result.extractedId;
  };

  return (
    <div className={`mt-8 rounded-[32px] border p-8 overflow-hidden transition-all duration-500 animate-in fade-in slide-in-from-bottom-4 ${
      isValid ? 'bg-emerald-50 border-emerald-200 shadow-xl shadow-emerald-100/50' : isWarning ? 'bg-amber-50 border-amber-200 shadow-xl shadow-amber-100/50' : 'bg-red-50 border-red-200 shadow-xl shadow-red-100/50'
    }`}>
      {/* Big Board Banner */}
      <div className={`mb-8 p-6 rounded-2xl text-center border-2 ${
        isValid ? 'bg-emerald-500 border-emerald-400 text-white shadow-lg shadow-emerald-200' : 'bg-amber-500 border-amber-400 text-white shadow-lg shadow-amber-200'
      }`}>
        <h2 className="text-2xl md:text-3xl font-black tracking-tighter uppercase mb-1">
          {isValid ? "Valid Government Document" : "Document Not Confirmed"}
        </h2>
        <p className="text-sm font-bold opacity-90 uppercase tracking-[0.2em]">
          {isValid ? "Identity Verified Successfully" : "Manual Checking Required"}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {/* ID Number Section */}
        <div className="bg-white/60 p-6 rounded-2xl shadow-sm border border-slate-100 text-center">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">
            {getIDLabel()}
          </span>
          <p className="text-3xl font-mono font-black text-slate-800 tracking-tight">
            {getIDValue()}
          </p>
        </div>
      </div>

      {/* KYC Certificate button removed as requested */}
    </div>
  );
};

export default ValidationResult;
