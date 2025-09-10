import React, { useState, useEffect, useRef } from 'react';
import Login from './components/Login';
import Header from './components/Header';
import BreedAnalysis from './components/BreedAnalysis';
import AdminPanel from './components/AdminPanel';
import { AnalysisResult, Language, User, ActivityLogEntry } from './types';
import { Page } from './components/common/Navbar';
import { analyzeCattleMedia, translateAnalysisResult } from './services/geminiService';
import { handleError } from './services/errorService';
import { getUsers } from './services/authService';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [language, setLanguage] = useState<Language>({ code: 'en-US', name: 'English' });
  const [currentPage, setCurrentPage] = useState<Page>('analysis');
  const [allUsers, setAllUsers] = useState<User[]>([]);

  // State for the analysis workflow
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [translatedResult, setTranslatedResult] = useState<AnalysisResult | null>(null);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const translationsCacheRef = useRef<Record<string, AnalysisResult>>({});
  const analysisCacheRef = useRef<Record<string, AnalysisResult>>({});

  // Effect to fetch all users when admin navigates to the admin panel
  useEffect(() => {
    const fetchUsers = async () => {
        if (currentPage === 'admin' && currentUser?.role === 'admin') {
            try {
                const userList = await getUsers();
                setAllUsers(userList);
            } catch (e) {
                setError(handleError(e, 'UserFetch'));
            }
        }
    };
    fetchUsers();
  }, [currentPage, currentUser]);


  const handleLogin = (user: User) => {
    setCurrentUser(user);
    // Reset page to default on login
    setCurrentPage(user.role === 'admin' ? 'admin' : 'analysis');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    // Reset all state on logout
    setSelectedFile(null);
    setPreview(null);
    setMediaType(null);
    setAnalysisResult(null);
    setTranslatedResult(null);
    setError(null);
    setAllUsers([]);
    setActivityLog([]);
    translationsCacheRef.current = {};
    analysisCacheRef.current = {};
  };

  const handleFileSelect = (file: File | null) => {
    if (file) {
        setSelectedFile(file);
        setPreview(URL.createObjectURL(file));
        setMediaType(file.type.startsWith('image/') ? 'image' : 'video');
        setAnalysisResult(null);
        setTranslatedResult(null);
        setError(null);
        translationsCacheRef.current = {};
    } else {
        setSelectedFile(null);
        setPreview(null);
        setMediaType(null);
    }
  };
  
  const getFileCacheKey = (file: File): string => {
    return `${file.name}-${file.size}-${file.lastModified}`;
  };

  const handleAnalyze = async () => {
    if (!selectedFile || !currentUser) return;

    const cacheKey = getFileCacheKey(selectedFile);
    if (analysisCacheRef.current[cacheKey]) {
        const cachedResult = analysisCacheRef.current[cacheKey];
        setAnalysisResult(cachedResult);
        translationsCacheRef.current['en-US'] = cachedResult;
        
        const newLogEntry: ActivityLogEntry = {
          id: Date.now(),
          userEmail: currentUser.email,
          breedName: cachedResult.breedName,
          timestamp: new Date(),
          confidence: cachedResult.breedConfidence,
        };
        setActivityLog(prevLog => [newLogEntry, ...prevLog].slice(0, 50));
        return; // Exit early, no API call needed
    }

    setIsLoading(true);
    setError(null);
    setAnalysisResult(null);
    setTranslatedResult(null);
    translationsCacheRef.current = {}; // Clear cache for new analysis
    try {
      const result = await analyzeCattleMedia(selectedFile);
      setAnalysisResult(result);
      analysisCacheRef.current[cacheKey] = result;
      translationsCacheRef.current['en-US'] = result; // Prime cache with original
      
      const newLogEntry: ActivityLogEntry = {
          id: Date.now(),
          userEmail: currentUser.email,
          breedName: result.breedName,
          timestamp: new Date(),
          confidence: result.breedConfidence
      };
      setActivityLog(prevLog => [newLogEntry, ...prevLog].slice(0, 50));

    } catch (e) {
      setError(handleError(e, 'CattleAnalysis'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const translate = async () => {
        if (!analysisResult) {
            setTranslatedResult(null);
            return;
        }

        // Check cache first
        const cached = translationsCacheRef.current[language.code];
        if (cached) {
            setTranslatedResult(cached);
            return;
        }

        // Handle English (base case, should already be in cache but good to have)
        if (language.code.startsWith('en')) {
            translationsCacheRef.current[language.code] = analysisResult;
            setTranslatedResult(analysisResult);
            return;
        }
        
        // Not in cache, not English -> perform translation
        setIsTranslating(true);
        setError(null);

        try {
            const translated = await translateAnalysisResult(analysisResult, language);
            translationsCacheRef.current[language.code] = translated;
            setTranslatedResult(translated);
        } catch (e) {
            setError(handleError(e, 'Translation'));
            // Fallback to original and cache it to prevent re-request on error
            translationsCacheRef.current[language.code] = analysisResult;
            setTranslatedResult(analysisResult); 
        } finally {
            setIsTranslating(false);
        }
    };

    translate();
  }, [analysisResult, language]);


  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  const renderCurrentPage = () => {
    switch (currentPage) {
        case 'analysis':
            return (
                 <BreedAnalysis 
                    language={language}
                    handleFileSelect={handleFileSelect}
                    preview={preview}
                    mediaType={mediaType}
                    handleAnalyze={handleAnalyze}
                    isLoading={isLoading}
                    isTranslating={isTranslating}
                    error={error}
                    translatedResult={translatedResult}
                />
            );
        case 'admin':
             return currentUser.role === 'admin' ? <AdminPanel users={allUsers} activityLog={activityLog} /> : <p>Access Denied.</p>;
        default:
            return <BreedAnalysis 
                        language={language}
                        handleFileSelect={handleFileSelect}
                        preview={preview}
                        mediaType={mediaType}
                        handleAnalyze={handleAnalyze}
                        isLoading={isLoading}
                        isTranslating={isTranslating}
                        error={error}
                        translatedResult={translatedResult}
                    />;
    }
  }

  return (
    <div className="bg-gray-50 min-h-screen font-sans">
      <Header 
        user={currentUser}
        onLogout={handleLogout} 
        language={language}
        setLanguage={setLanguage}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
      />
      <main className="py-8 px-4 sm:px-6 lg:px-8">
        {renderCurrentPage()}
      </main>
    </div>
  );
};

export default App;