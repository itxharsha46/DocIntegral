import { DocType, ValidationResult } from '../types';

export const patterns = {
  AADHAAR: /[2-9]{1}[0-9]{3}\s[0-9]{4}\s[0-9]{4}|[2-9]{1}[0-9]{11}/,
  PAN: /[A-Z]{5}[0-9]{4}[A-Z]{1}/,
  VOTER_ID: /[A-Z]{3}[0-9]{7}/,
  PASSPORT: /[A-Z]{1,2}[0-9]{6,8}/
};

// Verhoeff Algorithm for Aadhaar Validation
const d = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];

const p = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

const inv = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

const validateVerhoeff = (array: string) => {
  let c = 0;
  const invertedArray = array.split('').map(Number).reverse();
  for (let i = 0; i < invertedArray.length; i++) {
    c = d[c][p[i % 8][invertedArray[i]]];
  }
  return c === 0;
};

export const identifyAndValidate = (text: string): ValidationResult => {
  const upperText = text.toUpperCase();
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  const finalClean = (s: string) => s.replace(/\(S\)/g, '').replace(/MEE/g, '').replace(/[^A-Z\s]/g, ' ').replace(/\s+/g, ' ').trim();

  // Helper to extract DOB
  const dobMatch = upperText.match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/);
  const dob = dobMatch ? dobMatch[0] : "NOT DETECTED";

  // Helper to extract Name (Heuristic: First line that looks like a name and isn't a title/header)
  const extractName = () => {
    const nameKeywords = ['NAME', 'FULL NAME', 'NOM', 'NOMBRE'];
    const forbidden = ['GOVERNMENT', 'INDIA', 'INCOME TAX', 'DEPARTMENT', 'AADHAAR', 'PASSPORT', 'VOTER', 'ELECTION', 'COMMISSION', 'UNIQUE', 'IDENTIFICATION', 'AUTHORITY', 'CARD', 'PERMANENT', 'ACCOUNT'];
    const noise = [/\(S\)/g, /MEE/g, /[:\-]/g];
    
    const cleanLine = (l: string) => {
      let res = l.toUpperCase();
      noise.forEach(n => res = res.replace(n, ' '));
      return res.replace(/\s+/g, ' ').trim();
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].toUpperCase();
      
      // Skip lines with forbidden keywords or numbers
      if (forbidden.some(word => line.includes(word)) || /\d/.test(line)) continue;
      
      // If line explicitly says "Name:", take the rest or next line
      for (const kw of nameKeywords) {
        if (line.includes(kw)) {
          const parts = line.split(kw);
          const afterKw = parts.length > 1 ? parts[parts.length - 1] : "";
          const val = cleanLine(afterKw);
          
          if (val.length > 3) return val;
          if (lines[i+1]) {
            const nextLine = cleanLine(lines[i+1]);
            if (nextLine.length > 3 && !/\d/.test(nextLine)) return nextLine;
          }
        }
      }
      
      // Heuristic: First line with at least 2 words, only letters
      const cleaned = cleanLine(line);
      if (/^[A-Z\s]{5,40}$/.test(cleaned) && cleaned.split(' ').length >= 2) {
        // Skip lines that look like care-of/relation lines (common in Aadhaar)
        if (cleaned.includes('S O ') || cleaned.includes('D O ') || cleaned.includes('W O ') || cleaned.startsWith('C O ')) continue;
        
        // Check if next line is also part of the name (e.g. split surname/given name)
        if (lines[i+1]) {
          const next = cleanLine(lines[i+1]);
          if (/^[A-Z\s]{3,30}$/.test(next) && 
              !/\d/.test(next) &&
              !forbidden.some(word => next.includes(word)) &&
              !next.includes('BIRTH') &&
              !next.includes('PLACE')) {
            return `${cleaned} ${next}`.trim();
          }
        }
        return cleaned;
      }
    }
    return "NOT DETECTED";
  };

  const fullNameHeuristic = finalClean(extractName());

  // Helper to parse Passport MRZ (Machine Readable Zone)
  const parseMRZ = () => {
    const rawLines = text.split('\n').map(l => l.trim().toUpperCase());
    const cleanLines = rawLines.map(l => l.replace(/\s/g, ''));
    
    // Find lines that look like MRZ
    const line1Index = cleanLines.findIndex(l => l.startsWith('P<') && (l.match(/</g) || []).length > 5);
    const line2Index = cleanLines.findIndex(l => /^[A-Z0-9<]{9,44}$/.test(l) && l.includes('IND'));

    if (line1Index !== -1 && line2Index !== -1) {
      const cleanL1 = cleanLines[line1Index];
      const cleanL2 = cleanLines[line2Index];

      const namePart = cleanL1.substring(5);
      // Indian Passports use P<IND...
      // The name part is SURNAME<<GIVEN<NAME
      const [surnamePart, givenNamePart] = namePart.split('<<');
      
      const cleanMRZName = (raw: string) => {
        return raw
          .replace(/<+/g, ' ') // Replace fillers with space
          .trim()
          .toUpperCase();
      };

      const surname = cleanMRZName(surnamePart || "");
      const givenName = cleanMRZName(givenNamePart || "");
      // First Name = Given Name, Last Name = Surname
      const mrzFullName = `${givenName} ${surname}`.trim();

      const passportNumber = cleanL2.substring(0, 9).replace(/</g, '');
      
      const dobRaw = cleanL2.substring(13, 19).replace(/O/g, '0').replace(/I/g, '1');
      let mrzDob = "NOT DETECTED";
      if (/^\d{6}$/.test(dobRaw)) {
        const yStr = dobRaw.substring(0, 2);
        const m = dobRaw.substring(2, 4);
        const d = dobRaw.substring(4, 6);
        const fullY = parseInt(yStr) < 50 ? `20${yStr}` : `19${yStr}`;
        mrzDob = `${d}/${m}/${fullY}`;
      }

      const sexChar = cleanL2.substring(20, 21);
      const mrzGender = sexChar === 'M' ? 'MALE' : sexChar === 'F' ? 'FEMALE' : 'NOT DETECTED';

      const expiryRaw = cleanL2.substring(21, 27).replace(/O/g, '0').replace(/I/g, '1');
      let mrzExpiry = "NOT DETECTED";
      if (/^\d{6}$/.test(expiryRaw)) {
        const yStr = expiryRaw.substring(0, 2);
        const m = expiryRaw.substring(2, 4);
        const d = expiryRaw.substring(4, 6);
        mrzExpiry = `${d}/${m}/20${yStr}`;
      }

      return { mrzFullName, firstName: givenName, lastName: surname, passportNumber, mrzDob, mrzGender, mrzExpiry };
    }
    return null;
  };

  const mrzData = parseMRZ();

  // 1. Aadhaar Check
  const aadhaarMatches = text.match(/[2-9]{1}[0-9]{3}\s[0-9]{4}\s[0-9]{4}|[2-9]{1}[0-9]{11}/g);
  let validAadhaar = null;
  if (aadhaarMatches) {
    for (const match of aadhaarMatches) {
      const cleanUid = match.replace(/\s/g, '');
      if (validateVerhoeff(cleanUid)) {
        validAadhaar = cleanUid;
        break;
      }
    }
  }

  if (validAadhaar && (upperText.includes('GOVERNMENT OF INDIA') || upperText.includes('AADHAAR') || upperText.includes('UNIQUE IDENTIFICATION'))) {
    return {
      isValid: true,
      status: 'valid',
      extractedId: validAadhaar,
      message: "Aadhaar pattern and official keywords detected.",
      identifiedType: 'AADHAAR',
      documentType: 'Aadhaar Card',
      docType: 'AADHAAR',
      confidence: 0.98,
      extractedData: {
        fullName: fullNameHeuristic,
        uidNumber: validAadhaar,
        gender: upperText.includes('FEMALE') ? 'FEMALE' : upperText.includes('MALE') ? 'MALE' : 'NOT DETECTED',
        dateOfBirth: dob,
        isValidFormat: true
      }
    };
  }

// 2. PAN Check
  const panMatch = upperText.match(patterns.PAN);
  if (panMatch && (upperText.includes('INCOME TAX') || upperText.includes('PERMANENT ACCOUNT') || upperText.includes('CARD'))) {
    const panNumber = panMatch[0];
    const fourthChar = panNumber.charAt(3); // Status (P = Person)
    const fifthChar = panNumber.charAt(4);  // First letter of Surname

    let panAdvancedMessage = "PAN pattern and official keywords detected.";
    let panConfidence = 0.98;
    let finalStatus: 'valid' | 'warning' | 'error' = 'valid';

    // Advanced Name-Match Logic
    if (fullNameHeuristic && fullNameHeuristic !== "NOT DETECTED" && fullNameHeuristic.length > 1) {
      const nameParts = fullNameHeuristic.split(' ').filter(p => p.length > 0);
      // Grab the last word in the extracted name as the surname
      const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0];
      const expectedFifthChar = lastName.charAt(0).toUpperCase();

      if (fourthChar === 'P') {
        if (fifthChar === expectedFifthChar) {
          panAdvancedMessage = `✅ Advanced Security Check Passed: PAN 5th letter '${fifthChar}' perfectly matches surname '${lastName}'.`;
          panConfidence = 1.0;
        } else {
          panAdvancedMessage = `⚠️ Security Warning: PAN 5th letter is '${fifthChar}', but extracted surname is '${lastName}'. Possible forgery or OCR noise.`;
          panConfidence = 0.75;
          finalStatus = 'warning';
        }
      } else {
        panAdvancedMessage = `⚠️ Notice: PAN 4th letter is '${fourthChar}'. This indicates a Non-Individual entity (Company/Trust), not a person.`;
        finalStatus = 'warning';
      }
    }

    const nameParts = fullNameHeuristic.split(' ').filter(p => p.length > 0);
      const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0];
      const expectedFifthChar = lastName.charAt(0).toUpperCase();

      // --- ADD THIS TO PEEK INTO THE OCR'S BRAIN ---
      console.log("🧠 FULL NAME READ BY AI:", fullNameHeuristic);
      console.log("🔍 EXTRACTED SURNAME:", lastName);
      console.log(`⚖️ COMPARING: PAN Letter '${fifthChar}' vs Surname Letter '${expectedFifthChar}'`);
      // ----------------------------------------------

    return {
      isValid: true,
      status: finalStatus,
      extractedId: panNumber,
      message: panAdvancedMessage,
      identifiedType: 'PAN',
      documentType: 'PAN Card',
      docType: 'PAN',
      confidence: panConfidence,
      extractedData: {
        fullName: fullNameHeuristic,
        panNumber: panNumber,
        fatherName: "NOT DETECTED",
        dateOfBirth: dob,
        isValidFormat: true
      }
    };
  }

  // 3. Passport Check
  const passportMatch = upperText.match(patterns.PASSPORT);
  if (mrzData || (passportMatch && (upperText.includes('PASSPORT') || upperText.includes('REPUBLIC OF INDIA')))) {
    // Specific Passport Extraction
    let firstName = "NOT DETECTED";
    let lastName = "NOT DETECTED";
    let passportNumber = mrzData?.passportNumber || (passportMatch ? passportMatch[0] : "NOT DETECTED");
    let passportDob = mrzData?.mrzDob || dob;
    let gender = mrzData?.mrzGender || "NOT DETECTED";
    let expiryDate = mrzData?.mrzExpiry || "NOT DETECTED";
    let issueDate = "NOT DETECTED";

      // Visual Field Extraction - High Priority
    const surnameKeywords = [/SURNAME/i, /उपनाम/i, /SURNANE/i, /SURNANIE/i];
    const givenNameKeywords = [/GIVEN NAME\(S\)/i, /GIVEN NAMES/i, /GIVEN NAME/i, /दिया गया नाम/i, /\(S\) MEE/i];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].toUpperCase();
      
      // Surname
      let isSurnameLine = false;
      for (const kw of surnameKeywords) {
        if (typeof kw === 'string' ? line.includes(kw) : kw.test(line)) {
          isSurnameLine = true;
          let val = line.split(kw).pop()?.replace(/[:\-\/]/g, '').trim() || "";
          if (!val && lines[i+1]) {
            const next = lines[i+1].toUpperCase();
            if (!next.includes('NAME') && !next.includes('DATE') && !next.includes('INDIA') && !next.includes('PASSPORT')) val = next;
          }
          // Clean up common OCR noise like (S) or trailing fragments
          val = val.replace(/^\(S\)\s*/i, '').replace(/\(S\)$/i, '').replace(/MEE$/i, '').trim();
          if (val && val.length > 2 && !surnameKeywords.some(k => typeof k === 'string' ? val.includes(k) : k.test(val))) {
            lastName = val;
          }
          break;
        }
      }

      // Given Name
      for (const kw of givenNameKeywords) {
        if (typeof kw === 'string' ? line.includes(kw) : kw.test(line)) {
          let val = line.split(kw).pop()?.replace(/[:\-\/]/g, '').trim() || "";
          if (!val && lines[i+1]) {
            const next = lines[i+1].toUpperCase();
            if (!next.includes('NAME') && !next.includes('DATE') && !next.includes('INDIA') && !next.includes('PASSPORT')) val = next;
          }
          // Clean up common OCR noise
          val = val.replace(/^\(S\)\s*/i, '').replace(/\(S\)$/i, '').replace(/MEE$/i, '').trim();
          if (val && val.length > 2 && !givenNameKeywords.some(k => typeof k === 'string' ? val.includes(k) : k.test(val))) {
            firstName = val;
          }
          break;
        }
      }

      // Dates
      if (line.includes('DATE OF ISSUE') || line.includes('जारी करने की तिथि')) {
        const dateMatch = line.match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/);
        if (dateMatch) issueDate = dateMatch[0];
        else if (lines[i+1]) {
          const nextMatch = lines[i+1].match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/);
          if (nextMatch) issueDate = nextMatch[0];
        }
      }

      if (expiryDate === "NOT DETECTED" && (line.includes('DATE OF EXPIRY') || line.includes('समाप्ति की तिथि'))) {
        const dateMatch = line.match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/);
        if (dateMatch) expiryDate = dateMatch[0];
        else if (lines[i+1]) {
          const nextMatch = lines[i+1].match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/);
          if (nextMatch) expiryDate = nextMatch[0];
        }
      }

      if (gender === "NOT DETECTED" && (line.includes('SEX') || line.includes('GENDER') || line.includes('लिंग'))) {
        const sexPart = line.split(/SEX|GENDER|लिंग/)[1].trim();
        if (sexPart.includes('M') || sexPart.includes('पु')) gender = 'MALE';
        else if (sexPart.includes('F') || sexPart.includes('स्त्री')) gender = 'FEMALE';
      }
    }

    // Fallback to MRZ or Heuristic
    if (firstName === "NOT DETECTED" && mrzData?.firstName) firstName = mrzData.firstName;
    if (lastName === "NOT DETECTED" && mrzData?.lastName) lastName = mrzData.lastName;

    // Final Name Assembly & Noise Filtering
    let passportName = `${firstName} ${lastName}`.trim().toUpperCase();
    
    // If visual extraction produced obvious noise, prefer MRZ
    const isNoise = (s: string) => s.includes('(S)') || s.includes('MEE') || s.length < 3 || s.includes('NOT DETECTED');
    if (mrzData?.mrzFullName && (isNoise(firstName) || isNoise(lastName) || passportName.includes('NOT DETECTED'))) {
      passportName = mrzData.mrzFullName;
      firstName = mrzData.firstName;
      lastName = mrzData.lastName;
    } else if (passportName.includes('NOT DETECTED')) {
      passportName = mrzData?.mrzFullName || fullNameHeuristic;
    }

    passportName = finalClean(passportName);
    firstName = finalClean(firstName);
    lastName = finalClean(lastName);

    return {
      isValid: true,
      status: 'valid',
      extractedId: passportNumber,
      message: mrzData ? "Passport MRZ detected and parsed." : "Passport pattern detected.",
      identifiedType: 'PASSPORT',
      documentType: 'Indian Passport',
      docType: 'PASSPORT',
      confidence: mrzData ? 0.99 : 0.95,
      extractedData: {
        fullName: passportName,
        firstName: firstName,
        lastName: lastName,
        passportNumber: passportNumber,
        dateOfBirth: passportDob,
        gender: gender,
        dateOfIssue: issueDate,
        dateOfExpiry: expiryDate,
        isValidFormat: true
      }
    };
  }

  // 4. Voter ID Check
  const voterMatch = upperText.match(patterns.VOTER_ID);
  if (voterMatch && (upperText.includes('ELECTION COMMISSION') || upperText.includes('VOTER'))) {
    return {
      isValid: true,
      status: 'valid',
      extractedId: voterMatch[0],
      message: "Voter ID pattern detected.",
      identifiedType: 'VOTER_ID',
      documentType: 'Voter ID Card',
      docType: 'VOTER_ID',
      confidence: 0.95,
      extractedData: {
        fullName: fullNameHeuristic,
        voterIdNumber: voterMatch[0],
        dateOfBirth: dob,
        isValidFormat: true
      }
    };
  }

  // Fallbacks
  if (panMatch) {
    return { 
      isValid: true, status: 'warning', extractedId: panMatch[0], identifiedType: 'PAN', documentType: 'PAN Card', docType: 'PAN',
      message: "PAN pattern detected, but official keywords missing.", confidence: 0.8,
      extractedData: { fullName: fullNameHeuristic, panNumber: panMatch[0], dateOfBirth: dob, isValidFormat: true }
    };
  }
  
  if (validAadhaar) {
    return { 
      isValid: true, status: 'warning', extractedId: validAadhaar, identifiedType: 'AADHAAR', documentType: 'Aadhaar Card', docType: 'AADHAAR',
      message: "Aadhaar pattern detected, but official keywords missing.", confidence: 0.8,
      extractedData: { fullName: fullNameHeuristic, uidNumber: validAadhaar, dateOfBirth: dob, isValidFormat: true }
    };
  }

  return {
    isValid: false,
    status: 'error',
    message: "No standard government document format was recognized.",
    identifiedType: 'UNKNOWN',
    documentType: 'Unrecognized Document',
    docType: 'UNKNOWN',
    confidence: 0.1,
    extractedData: {
      fullName: "Unknown",
      isValidFormat: false
    }
  };
};

export const getDisplayName = (type: DocType): string => {
  switch (type) {
    case 'AADHAAR': return 'Aadhaar Card';
    case 'PAN': return 'PAN Card';
    case 'VOTER_ID': return 'Voter ID Card';
    case 'PASSPORT': return 'Indian Passport';
    default: return 'Unrecognized Document';
  }
};

// ============================================================================
// NEW DATABASE & AUTHENTICATION INTEGRATION
// ============================================================================

const API_BASE_URL = 'http://localhost:5000/api';

/**
 * Retrieves the JWT token from local storage
 */
export const getAuthToken = () => {
    return localStorage.getItem('jwt_token');
};

/**
 * Logs a user in and saves the secure token
 */
export const loginToBackend = async (username: string, password: string) => {
  try {
    const response = await fetch('http://127.0.0.1:5000/api/Auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (response.ok) {
      localStorage.setItem('jwt_token', data.token || data.Token);
      localStorage.setItem('user_role', data.role || data.Role || 'User'); 
      return { success: true };
    } else {
      return { success: false, message: data };
    }
  } catch (error) {
    return { success: false, message: "Server connection failed." };
  }
};

/**
 * Retrieves the user's role
 */
export const getUserRole = () => {
  return localStorage.getItem('user_role');
};

/**
 * Sends the extracted ID from your scanner to the .NET SQLite Database for validation
 */
export const verifyAgainstSecureDatabase = async (docType: string, docNumber: string) => {
    const token = getAuthToken();

    if (!token) {
        return { isValid: false, message: "Authentication required. Please log in first." };
    }

    try {
        const response = await fetch(`${API_BASE_URL}/Document/validate`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}` 
            },
            body: JSON.stringify({ 
                documentType: docType, 
                documentNumber: docNumber 
            }),
        });

        // --- THE TRIPWIRE ---
        if (response.status === 401) {
            window.dispatchEvent(new Event('auth_expired'));
            return { isValid: false, message: "Session expired. Please log in again." };
        }
        // --------------------

        return await response.json(); 
    } catch (error) {
        console.error("Database connection error:", error);
        return { isValid: false, message: "Could not connect to the secure database." };
    }
};

// ==========================================
// ADMIN DASHBOARD API CALLS
// ==========================================

export const fetchAllSavedIds = async () => {
  try {
    const token = getAuthToken();
    const response = await fetch('http://127.0.0.1:5000/api/Document/all-ids', { // <--- THE FIXED LINK
      headers: { 'Authorization': `Bearer ${token}` }
    });
    // --- THE TRIPWIRE ---
    if (response.status === 401) {
      window.dispatchEvent(new Event('auth_expired'));
      return [];
    }
    // --------------------

    if (!response.ok) return [];
    return await response.json();
  } catch (error) {
    console.error("Fetch error", error);
    return [];
  }
};

export const deleteSavedId = async (id: number) => {
  const token = getAuthToken();
  try {
    const response = await fetch(`http://127.0.0.1:5000/api/Document/delete-id/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    // --- THE TRIPWIRE ---
    if (response.status === 401) {
      window.dispatchEvent(new Event('auth_expired'));
      return false; // MUST RETURN FALSE, NOT AN EMPTY ARRAY
    }
    // --------------------

    return response.ok;
  } catch (error) {
    console.error("Failed to delete ID", error);
    return false;
  }
};

export const addNewSavedId = async (documentType: string, documentNumber: string) => {
  const token = getAuthToken(); 
  try {
    const response = await fetch('http://127.0.0.1:5000/api/Document/add-id', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}` 
      },
      body: JSON.stringify({ documentType, documentNumber })
    });

    // --- THE TRIPWIRE ---
    if (response.status === 401) {
      window.dispatchEvent(new Event('auth_expired'));
      return false; // MUST RETURN FALSE, NOT AN EMPTY ARRAY
    }
    // --------------------

    return response.ok;
  } catch (error) {
    console.error("Failed to add ID", error);
    return false;
  }
};

export const createNewUser = async (username: string, password: string, role: string) => {
  try {
    const response = await fetch('http://127.0.0.1:5000/api/Auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, role })
    });
    return response.ok;
  } catch (error) {
    console.error("Failed to create user", error);
    return false;
  }
};