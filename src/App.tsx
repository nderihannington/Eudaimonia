/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Menu, X, ArrowRight, Calendar, Tag, ChevronLeft, ChevronRight, Check, Bold, Italic, Underline, Undo, Redo, LogIn, LogOut, User as UserIcon, Share2, Copy, Loader2, Lock, Unlock, Edit } from 'lucide-react';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  OperationType, 
  handleFirestoreError, 
  serverTimestamp 
} from './lib/firebase';
import { User } from 'firebase/auth';
import { analytics, AnalyticsEvent } from './services/analyticsService';

const NAV_LINKS = [
  { name: 'About', href: '#about' },
  { name: 'Practices', href: '#practices' },
  { name: 'Philosophy', href: '#philosophy' },
  { name: 'Focus Practice', href: '#focus' },
  { name: 'Mastery Journal', href: '#journal' },
];

const JOURNAL_TAGS = ['Virtue', 'Mindfulness', 'Stoicism', 'Gratitude', 'Purpose', 'Inquiry'];

const PILLARS_CONFIG = [
  { id: 'ikigai', title: 'Ikigai', prompt: 'What is my reason for being today?', color: 'bg-saffron', icon: 'compass' },
  { id: 'hagakure', title: 'Hagakure', prompt: 'What did I overcome with courage?', color: 'bg-forest', icon: 'mountain' },
  { id: 'shikata', title: 'Shikata', prompt: 'What did I let go of?', color: 'bg-lavender', icon: 'wind' },
  { id: 'mottainai', title: 'Mottainai', prompt: 'How did I avoid waste?', color: 'bg-sage', icon: 'leaf' },
  { id: 'shoshin', title: 'Shoshin', prompt: 'In what way did I improve towards mastery today?', color: 'bg-terra', icon: 'sparkles' },
  { id: 'telos', title: 'Telos', prompt: 'How did I align with my ultimate goal today?', color: 'bg-sky', icon: 'seedling' },
];

export default function App() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showGlobalSuccess, setShowGlobalSuccess] = useState(false);

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Mastery Journal State (6 Pillars)
  const [pillars, setPillars] = useState(() => {
    const saved = localStorage.getItem('eudaimonia_pillars_v3');
    const defaults = {
      ikigai: '',
      hagakure: '',
      shikata: '',
      mottainai: '',
      shoshin: '',
      telos: ''
    };
    if (saved) return JSON.parse(saved);
    return defaults;
  });

  // Custom Prompts State
  const [customPrompts, setCustomPrompts] = useState(() => {
    const saved = localStorage.getItem('eudaimonia_prompts_v1');
    const defaults = PILLARS_CONFIG.reduce((acc, p) => ({ ...acc, [p.id]: p.prompt }), {});
    if (saved) return JSON.parse(saved);
    return defaults;
  });

  const [isEditingPrompts, setIsEditingPrompts] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Focus Game State
  const [gameStatus, setGameStatus] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [cards, setCards] = useState<any[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [matchedCards, setMatchedCards] = useState<number[]>([]);
  const [gameTime, setGameTime] = useState(0);
  const [bestTimes, setBestTimes] = useState(() => {
    const saved = localStorage.getItem('eudaimonia_best_times');
    return saved ? JSON.parse(saved) : { easy: null, medium: null, hard: null };
  });
  const timerRef = useRef<any>(null);

  const copyToClipboard = (text: string, id: number) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  // Sync Best Times with Firestore
  useEffect(() => {
    if (!user || !user.emailVerified) return;

    const scoresRef = doc(db, 'users', user.uid, 'game', 'scores');
    const unsubscribe = onSnapshot(scoresRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        if (data.bestTimes) setBestTimes(data.bestTimes);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}/game/scores`);
    });

    return () => unsubscribe();
  }, [user]);

  // Local Storage Fallback for Best Times
  useEffect(() => {
    if (!user || !user.emailVerified) {
      localStorage.setItem('eudaimonia_best_times', JSON.stringify(bestTimes));
    }
  }, [bestTimes, user]);

  const saveBestTime = async (level: string, time: number) => {
    const currentBest = bestTimes[level];
    if (currentBest === null || time < currentBest) {
      const newBestTimes = { ...bestTimes, [level]: time };
      setBestTimes(newBestTimes);

      if (user && user.emailVerified) {
        const scoresRef = doc(db, 'users', user.uid, 'game', 'scores');
        try {
          await setDoc(scoresRef, {
            bestTimes: newBestTimes,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/game/scores`);
        }
      }
    }
  };

  const ZEN_SYMBOLS = [
    'compass', 'mountain', 'wind', 'leaf', 'sparkles', 'seedling', 
    'virtue', 'mind', 'stillness', 'flow', 'void', 'unity'
  ];

  const initializeGame = () => {
    const cardCount = difficulty === 'easy' ? 6 : difficulty === 'medium' ? 8 : 12;
    const icons = ZEN_SYMBOLS.slice(0, cardCount);
    const pairIcons = [...icons, ...icons];
    const shuffled = pairIcons
      .sort(() => Math.random() - 0.5)
      .map((icon, index) => ({ id: index, icon, isFlipped: false }));
    
    setCards(shuffled);
    setMatchedCards([]);
    setFlippedCards([]);
    setGameTime(0);
    setGameStatus('playing');

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setGameTime(prev => prev + 0.01);
    }, 10);
  };

  const handleCardClick = (id: number) => {
    if (gameStatus !== 'playing' || flippedCards.length === 2 || matchedCards.includes(id) || flippedCards.includes(id)) return;

    const newFlipped = [...flippedCards, id];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const firstCard = cards[newFlipped[0]];
      const secondCard = cards[newFlipped[1]];

      if (firstCard.icon === secondCard.icon) {
        setMatchedCards(prev => [...prev, ...newFlipped]);
        setFlippedCards([]);
        
        if (matchedCards.length + 2 === cards.length) {
          setGameStatus('finished');
          clearInterval(timerRef.current);
          saveBestTime(difficulty, parseFloat(gameTime.toFixed(2)));
        }
      } else {
        setTimeout(() => setFlippedCards([]), 1000);
      }
    }
  };

  const formatTime = (time: number) => {
    return time.toFixed(2);
  };

  // Handlers
  const handleLogin = async () => {
    if (authLoading) return;
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      const errorCode = error.code || '';
      const errorMessage = error.message || '';
      
      if (errorCode === 'auth/popup-blocked') {
        alert('The login popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (
        errorCode === 'auth/cancelled-popup-request' || 
        errorCode === 'auth/popup-closed-by-user' ||
        errorMessage.includes('auth/cancelled-popup-request') ||
        errorMessage.includes('auth/popup-closed-by-user')
      ) {
        // Expected behavior when user cancels or system interrupts
      } else {
        console.error('Login failed', error);
        alert(`Authentication failed: ${error.message}`);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      // Reset local state to defaults on logout if desired, or keep it.
      // We'll keep it for now as a guest mode.
    } catch (error) {
      console.error('Logout failed', error);
    }
  };

  // Auth Effect
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      setAuthLoading(false);

      if (user) {
        if (!user.emailVerified) {
          console.warn('User email is not verified. Firestore access may be restricted.');
        }

        // Sync profile to Firestore
        const userRef = doc(db, 'users', user.uid);
        try {
          const userDoc = await getDoc(userRef);
          if (!userDoc.exists() && user.emailVerified) {
            await setDoc(userRef, {
              email: user.email,
              displayName: user.displayName,
              photoURL: user.photoURL,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Sync Journal Data Effect
  useEffect(() => {
    if (!user || !user.emailVerified) return;

    const journalRef = doc(db, 'users', user.uid, 'journal', 'state');
    
    // Subscribe to changes
    const unsubscribe = onSnapshot(journalRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        if (data.pillars) setPillars(data.pillars);
        if (data.customPrompts) setCustomPrompts(data.customPrompts);
      } else {
        // Initialize if first time
        saveToFirebase(pillars, customPrompts);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}/journal/state`);
    });

    return () => unsubscribe();
  }, [user]);

  // Local Storage Fallback
  useEffect(() => {
    if (!user || !user.emailVerified) {
      localStorage.setItem('eudaimonia_pillars_v3', JSON.stringify(pillars));
    }
  }, [pillars, user]);

  useEffect(() => {
    if (!user || !user.emailVerified) {
      localStorage.setItem('eudaimonia_prompts_v1', JSON.stringify(customPrompts));
    }
  }, [customPrompts, user]);

  const saveToFirebase = async (currentPillars: any, currentPrompts: any) => {
    if (!user || !user.emailVerified) return;
    const journalRef = doc(db, 'users', user.uid, 'journal', 'state');
    try {
      await setDoc(journalRef, {
        pillars: currentPillars,
        customPrompts: currentPrompts,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/journal/state`);
    }
  };

  // Mastery Progress Calculation
  const getMasteryProgress = () => {
    const values = Object.values(pillars) as string[];
    const completed = values.filter(val => val && val.trim().length > 10).length;
    return (completed / 6) * 100;
  };

  const updatePillar = (id: string, value: string) => {
    setPillars((prev: any) => ({ ...prev, [id]: value }));
  };

  const updatePrompt = (id: string, value: string) => {
    setCustomPrompts((prev: any) => ({ ...prev, [id]: value }));
  };

  const handleSave = async () => {
    setSaveStatus('saving');
    
    if (user) {
      await saveToFirebase(pillars, customPrompts);
    }
    
    // Simulated delay for UI feel
    setTimeout(() => {
      setSaveStatus('saved');
      setShowGlobalSuccess(true);
      setTimeout(() => {
        setSaveStatus('idle');
        setShowGlobalSuccess(false);
      }, 3000);
    }, 800);
  };

  // Inline SVG Success Check
  const SuccessCheck = ({ size = 20 }: { size?: number }) => (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="4" 
      strokeLinecap="round" 
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );

  // New Minimalist Icons
  const Icons = {
    compass: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
    ),
    mountain: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>
    ),
    wind: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>
    ),
    leaf: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>
    ),
    sparkles: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/></svg>
    ),
    seedling: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22V8"/><path d="M5 12c0-3 1.35-5.11 3.5-6 2.15.89 3.5 3 3.5 6 0 3-1.35 5.11-3.5 6-2.15-.89-3.5-3-3.5-6Z"/><path d="M12 8c0-3 1.35-5.11 3.5-6 2.15.89 3.5 3 3.5 6 0 3-1.35 5.11-3.5 6-2.15-.89-3.5-3-3.5-6Z"/></svg>
    ),
    virtue: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
    ),
    mind: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z"/></svg>
    ),
    stillness: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18"/><path d="M5 12h14"/><path d="M8 8l8 8"/><path d="M16 8l-8 8"/></svg>
    ),
    flow: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>
    ),
    void: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>
    ),
    unity: () => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="12" r="3"/></svg>
    )
  };

  // SVG Tooltip Component
  const PhilosophicalTerm = ({ term, definition }: { term: string; definition: string }) => {
    return (
      <span className="relative inline-block group cursor-help">
        <span className="relative z-10 font-bold border-b-2 border-shoshin/30 group-hover:border-shoshin transition-colors">
          {term}
        </span>
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full w-48 p-4 bg-ink text-base text-[10px] uppercase tracking-widest font-black leading-relaxed opacity-0 group-hover:opacity-100 transition-all duration-500 pointer-events-none z-50 shadow-2xl border border-white/10 text-center">
          {definition}
          <span className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[6px] border-t-ink" />
        </span>
      </span>
    );
  };

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-base relative overflow-x-hidden">
      {/* Navigation */}
      <nav 
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-700 px-8 ${
          scrolled 
            ? 'py-4 bg-base/80 backdrop-blur-md border-b border-ink/5' 
            : 'py-10 bg-transparent'
        }`}
        id="navbar"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Left: Logo */}
          <div className="flex-1 flex justify-start">
            <a href="/" className="text-xl font-serif text-smallcaps tracking-[0.2em] text-ink">
              eudaimonia
            </a>
          </div>

          {/* Center: Desktop Nav Toggle / Links placeholder */}
          <div className="flex-1 hidden md:flex justify-center gap-12">
            {NAV_LINKS.map(link => (
              <a 
                key={link.name} 
                href={link.href}
                className="text-[10px] uppercase tracking-[0.2em] font-medium text-ink/40 hover:text-ink transition-colors duration-300"
              >
                {link.name}
              </a>
            ))}
          </div>

          {/* Right: Menu & CTA */}
          <div className="flex-1 flex justify-end items-center gap-8">
            <button 
              onClick={() => setIsMenuOpen(true)}
              className="md:hidden flex items-center gap-3 group focus:outline-none"
              id="menu-trigger"
            >
              <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-ink/60 group-hover:text-ink">
                Menu
              </span>
            </button>

            <div className="hidden md:flex items-center gap-6">
              {!user ? (
                <button 
                  onClick={handleLogin}
                  className="px-6 py-2 bg-ink text-base text-[10px] uppercase tracking-[0.2em] font-medium hover:bg-terra transition-all duration-500 rounded-sm flex items-center gap-2"
                >
                  <LogIn size={14} />
                  Login
                </button>
              ) : (
                <div className="flex items-center gap-4 group relative">
                  <div className="flex flex-col items-end">
                    <span className="text-[9px] uppercase tracking-[0.2em] font-black text-ink">{user.displayName}</span>
                    <button 
                      onClick={handleLogout}
                      className="text-[8px] uppercase tracking-widest text-terra hover:underline"
                    >
                      Logout
                    </button>
                  </div>
                  {user.photoURL ? (
                    <img src={user.photoURL} className="w-8 h-8 rounded-full border border-ink/10" alt="" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-ink/5 flex items-center justify-center">
                      <UserIcon size={14} className="text-ink/40" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Menu Overlay */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-base flex flex-col items-center justify-center pointer-events-auto"
            id="menu-overlay"
          >
            <button 
              onClick={() => setIsMenuOpen(false)}
              className="absolute top-10 right-10 p-4 transition-transform hover:rotate-90 duration-500"
            >
              <X size={24} strokeWidth={1} />
            </button>
            
            <div className="flex flex-col items-center gap-8">
              {NAV_LINKS.map((link, i) => (
                <motion.a
                  key={link.name}
                  href={link.href}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.1 * i, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => setIsMenuOpen(false)}
                  className="text-4xl md:text-6xl font-serif text-ink/30 hover:text-ink transition-colors duration-500"
                >
                  {link.name}
                </motion.a>
              ))}
              
              {/* Mobile Auth */}
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.8 }}
                className="mt-8"
              >
                {!user ? (
                  <button 
                    onClick={handleLogin}
                    className="flex items-center gap-4 text-xl font-serif text-ink/30 hover:text-ink transition-colors"
                  >
                    <LogIn size={20} /> Login
                  </button>
                ) : (
                  <div className="flex flex-col items-center gap-4">
                    <span className="text-xl font-serif text-ink">{user.displayName}</span>
                    <button 
                      onClick={handleLogout}
                      className="text-sm uppercase tracking-widest text-terra"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
            
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="absolute bottom-20 text-[10px] uppercase tracking-widest text-ink/40"
            >
              Flourishing is a practice, not a destination.
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Section */}
      <main>
        <section className="min-h-screen flex flex-col items-center justify-center px-6 pt-32 pb-20 relative bg-base overflow-hidden" id="hero">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-5xl w-full text-center relative z-10"
          >
            <h1 className="text-6xl md:text-[10rem] leading-[0.85] mb-12 text-ink font-black uppercase tracking-tighter">
              The Art of human <br />
              <span className="italic font-serif normal-case text-terra drop-shadow-sm">Flourishing</span>
            </h1>
            
            <p className="text-lg md:text-2xl font-bold text-ink/70 max-w-xl mx-auto mb-16 leading-relaxed selection:bg-saffron selection:text-ink">
              A modern toolkit for intentional living and psychological well-being. Built on the pillars of Eudaimonia.
            </p>

            <div className="flex justify-center">
              <a 
                href="#about" 
                className="btn-solid text-xl"
              >
                Begin Your Journey
              </a>
            </div>
          </motion.div>

          {/* Background Detail */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 w-[120vw] h-[120vw] bg-[radial-gradient(circle_at_center,rgba(231,111,81,0.05)_0%,transparent_70%)] animate-pulse" />
        </section>

        {/* About Section: The Core Philosophy */}
        <section className="py-40 px-8 bg-base relative overflow-hidden" id="about">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-32 items-start">
              <motion.div 
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 1.2, ease: [0.215, 0.61, 0.355, 1] }}
                className="space-y-12"
              >
                <div className="space-y-4">
                  <span className="text-[10px] uppercase tracking-[0.4em] font-black text-terra">A Legacy of Flourishing</span>
                  <h2 className="text-6xl md:text-8xl font-black text-ink leading-none">
                    More Than <br /> a Method.
                  </h2>
                </div>
                
                <div className="space-y-8 text-xl font-medium text-ink/70 leading-relaxed">
                  <p>
                    Eudaimonia is not a destination, but the <PhilosophicalTerm term="Way" definition="The continuous practice of aligning one's character with excellence." /> of active self-realization. We draw from the deep wells of <PhilosophicalTerm term="Stoicism" definition="A school of Hellenistic philosophy that teaches the development of self-control and fortitude." /> and <PhilosophicalTerm term="Zen" definition="A school of Mahayana Buddhism that emphasizes meditation and direct intuition." /> to provide a modern scaffolding for the human spirit.
                  </p>
                  <p>
                    In a world of fragmented attention, we return to the <PhilosophicalTerm term="Classical Virtues" definition="Commonly cited as Wisdom, Justice, Courage, and Temperance." />—transforming ancient abstractions into a practical, data-driven system for modern mastery.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-12 pt-8">
                  <div className="space-y-3">
                    <h4 className="text-sm font-black uppercase tracking-widest text-ink">Modern Application</h4>
                    <p className="text-sm text-ink/50 leading-relaxed">Behavioral science meets philosophical rigor to cultivate lasting psychological resilience.</p>
                  </div>
                  <div className="space-y-3">
                    <h4 className="text-sm font-black uppercase tracking-widest text-ink">Ancient Wisdom</h4>
                    <p className="text-sm text-ink/50 leading-relaxed">Synthesizing the best of East and West to define the architecture of a good life.</p>
                  </div>
                </div>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, scale: 0.98 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 1.5, ease: [0.215, 0.61, 0.355, 1] }}
                className="relative"
              >
                {/* Visual Representation of the "About" concept */}
                <div className="aspect-[4/5] bg-ink/5 border-2 border-ink shadow-[40px_40px_0px_0px_rgba(231,111,81,0.1)] relative overflow-hidden group">
                   <img 
                      src="https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?q=80&w=2070&auto=format&fit=crop" 
                      alt="Philosophy of The Way"
                      className="w-full h-full object-cover grayscale mix-blend-multiply opacity-30 group-hover:scale-110 transition-transform duration-1000"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 flex flex-col justify-end p-12 text-ink">
                      <div className="space-y-6">
                        <div className="h-0.5 w-12 bg-terra" />
                        <h3 className="text-3xl font-serif italic">"The unexamined life is not worth living."</h3>
                        <p className="text-[10px] uppercase tracking-[0.3em] font-black opacity-50">— Socrates</p>
                      </div>
                    </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Practices Intro (Zen Landscape Focus) */}
        <section className="py-40 px-8 bg-ink text-base overflow-hidden" id="vision">
          <div className="max-w-7xl mx-auto">
             <div className="grid grid-cols-1 lg:grid-cols-2 gap-24 items-center">
                <motion.figure 
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 1.4, ease: [0.215, 0.61, 0.355, 1] }}
                  className="relative group lg:order-2"
                >
                  <div className="absolute -inset-4 border-2 border-base/20 translate-x-4 translate-y-4 -z-10 transition-transform group-hover:translate-x-6 group-hover:translate-y-6" />
                  <div className="relative overflow-hidden border-4 border-base shadow-[20px_20px_0px_0px_rgba(255,255,255,0.05)]">
                    <img 
                      src="https://images.unsplash.com/photo-1542044896530-05d85be9b11a?q=80&w=2050&auto=format&fit=crop" 
                      alt="The Zen Landscape - Mastery Through Repetition"
                      className="w-full aspect-[4/3] object-cover transition-transform duration-1000 group-hover:scale-110"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-ink/20 group-hover:bg-transparent transition-colors" />
                    <figcaption className="absolute bottom-6 left-6 right-6">
                       <span className="inline-block bg-base text-ink px-6 py-3 text-sm font-black uppercase tracking-[0.3em] shadow-xl">
                         The Zen Landscape: Mastery Through Repetition
                       </span>
                    </figcaption>
                  </div>
                </motion.figure>

                <motion.div 
                   initial={{ opacity: 0, y: 20 }}
                   whileInView={{ opacity: 1, y: 0 }}
                   viewport={{ once: true, margin: "-100px" }}
                   transition={{ duration: 1.2, delay: 0.2, ease: [0.215, 0.61, 0.355, 1] }}
                   className="space-y-12 lg:order-1"
                >
                   <div className="space-y-4">
                      <span className="text-terra font-black uppercase tracking-[0.4em] text-xs">The Vision</span>
                      <h2 className="text-6xl md:text-8xl font-black leading-none text-base">The Zen <br /> Landscape.</h2>
                   </div>
                   <p className="text-xl text-base/60 leading-relaxed max-w-lg font-bold">
                     Our visual system, the Zen Landscape, is inspired by traditional ink wash paintings. It represents the psychological state of 'Mushin' (no mind)—a clarity achieved when action and intention become one. 
                   </p>
                   <div className="grid grid-cols-2 gap-8">
                      <div className="space-y-2">
                         <span className="text-saffron text-2xl font-black">01 //</span>
                         <p className="text-xs uppercase tracking-widest font-black text-base/40">Intellectual Virtue</p>
                      </div>
                      <div className="space-y-2">
                         <span className="text-sage text-2xl font-black">02 //</span>
                         <p className="text-xs uppercase tracking-widest font-black text-base/40">Practical Wisdom</p>
                      </div>
                   </div>
                </motion.div>
             </div>
          </div>
        </section>

        {/* Testimonials Section: Voices of the Way */}
        <motion.section 
          className="py-40 px-8 bg-base" 
          id="testimonials"
          onViewportEnter={() => analytics.track(AnalyticsEvent.SECTION_VIEW, { section: 'testimonials' })}
          viewport={{ once: true, amount: 0.1 }}
        >
          <div className="max-w-7xl mx-auto">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 1, ease: [0.215, 0.61, 0.355, 1] }}
              className="text-center mb-24"
            >
              <h2 className="text-6xl md:text-8xl font-black text-ink mb-6 uppercase tracking-tighter">
                Voices of the Way
              </h2>
              <div className="w-24 h-1 bg-ink mx-auto mb-8" />
              <p className="text-[10px] uppercase tracking-[0.4em] font-black text-ink/30 italic">The Community of Flourishing</p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
              {[
                {
                  quote: "Eudaimonia shifted my perspective from achieving perfection to embracing the constant growth of the beginner’s mind.",
                  name: "A. Nderi",
                  title: "Data Architect",
                  initials: "AN",
                  color: "border-terra",
                  bg: "bg-terra"
                },
                {
                  quote: "The discipline of the physical has finally grounded my mental chaos. This isn't just a tracker; it's a way of life.",
                  name: "S. Chen",
                  title: "Martial Artist",
                  initials: "SC",
                  color: "border-forest",
                  bg: "bg-forest"
                },
                {
                  quote: "Learning to release what I cannot control has been my greatest breakthrough. The Spirit module is a daily sanctuary.",
                  name: "M. Lawson",
                  title: "Creative Director",
                  initials: "ML",
                  color: "border-saffron",
                  bg: "bg-saffron"
                }
              ].map((t, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ delay: i * 0.15, duration: 1.2, ease: [0.215, 0.61, 0.355, 1] }}
                  className={`group relative p-10 bg-white border-2 ${t.color} hover:-translate-y-2 hover:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.1),0_0_20px_-5px_var(--color-ink)] transition-all duration-500`}
                >
                  <span className="absolute -top-8 -right-4 text-[12rem] font-serif leading-none text-ink/5 select-none pointer-events-none transition-all duration-700 group-hover:text-ink/10 group-hover:scale-110">
                    “
                  </span>
                  
                  <blockquote className="relative z-10 space-y-10">
                    <p className="text-lg font-sans font-bold leading-relaxed text-ink group-hover:text-ink transition-colors">
                      {t.quote}
                    </p>
                    
                    <footer className="flex items-center justify-between gap-5">
                      <div className="flex items-center gap-5">
                        <div className={`w-12 h-12 rounded-full ${t.bg} flex items-center justify-center text-base text-[12px] font-black tracking-widest flex-shrink-0 shadow-lg`}>
                          {t.initials}
                        </div>
                        <div className="flex flex-col">
                          <cite className="not-italic text-sm font-serif font-black text-ink uppercase tracking-tight">
                            {t.name}
                          </cite>
                          <span className="text-[9px] uppercase tracking-[0.2em] font-black text-ink/40">
                            {t.title}
                          </span>
                        </div>
                      </div>
                      
                      <button 
                        onClick={() => {
                          copyToClipboard(t.quote, i);
                          analytics.track(AnalyticsEvent.BUTTON_CLICK, { 
                            section: 'testimonials', 
                            button_name: 'share_testimonial',
                            item_id: t.name
                          });
                        }}
                        className="p-3 rounded-full hover:bg-ink/5 transition-colors group/btn relative"
                        title="Copy Testimonial"
                      >
                        {copiedId === i ? (
                          <Check size={16} className="text-forest" />
                        ) : (
                          <Share2 size={16} className="text-ink/30 group-hover/btn:text-ink transition-colors" />
                        )}
                        <AnimatePresence>
                          {copiedId === i && (
                            <motion.span 
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: -25 }}
                              exit={{ opacity: 0 }}
                              className="absolute left-1/2 -translate-x-1/2 text-[8px] uppercase tracking-widest font-black text-forest whitespace-nowrap bg-white px-2 py-1 border border-forest/20 shadow-sm"
                            >
                              Copied
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </button>
                    </footer>
                  </blockquote>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.section>

        {/* Philosophy Intro */}
        <section className="py-40 px-8" id="philosophy">
          <div className="max-w-7xl mx-auto space-y-32">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-20 items-center">
              <div className="space-y-10">
                <span className="text-[10px] uppercase tracking-[0.3em] text-ink/40 block">01 / The Core</span>
                <h2 className="text-4xl md:text-6xl leading-tight text-ink">
                  Eudaimonia: Beyond <br /> <span className="italic">Happiness.</span>
                </h2>
                <div className="space-y-6 text-ink/60 font-light leading-relaxed max-w-lg">
                  <p>
                    Unlike modern "happiness"—often defined as a fleeting emotional state—Aristotelian flourishing, or <PhilosophicalTerm term="Eudaimonia" definition="Aristotelian flourishing; an activity of the soul in accordance with virtue." />, is an activity of the soul in accordance with virtue. It is the steady growth toward one's highest potential.
                  </p>
                  <p>
                    Today, we bridge this ancient wisdom with <span className="text-ink/80 font-medium tracking-tight">Eudaimonic Wellbeing</span> in positive psychology—the science of self-determination, competence, and meaningful connection. It is the realization of the <PhilosophicalTerm term="Daimon" definition="The individual's 'true self' or inner spirit that guides one toward their telos." />, the unique "true self" within.
                  </p>
                </div>
              </div>
              <div className="relative aspect-[4/5] bg-ink/5 overflow-hidden group">
                <img 
                  src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=2070&auto=format&fit=crop" 
                  alt="Minimalist Zen Landscape"
                  className="w-full h-full object-cover mix-blend-multiply opacity-20 grayscale transition-transform duration-1000 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            {/* Principles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-16 md:gap-8 pt-20 border-t border-ink/5">
              {[
                { 
                  title: 'Arête', 
                  definition: 'Moral virtue or excellence of any kind; the act of living up to one\'s full potential.',
                  subtitle: 'Excellence as Habit',
                  desc: 'We do not act rightly because we have virtue, but we rather have these because we have acted rightly. Flourishing is the sum of intentional repetitions.' 
                },
                { 
                  title: 'Phronesis', 
                  definition: 'Practical wisdom; the ability to discern the right course of action in specific situations.',
                  subtitle: 'Practical Wisdom',
                  desc: 'Linking intellectual understanding to daily conduct. It is the ability to navigate complex ethical landscapes with clarity and balanced judgment.' 
                },
                { 
                  title: 'Telos', 
                  definition: 'The ultimate end, purpose, or goal of a thing or person.',
                  subtitle: 'Purpose-Driven Existence',
                  desc: 'Living with the end in mind. Aligning modern goals with the ultimate human aim: a life well-lived and a spirit well-cultivated.' 
                },
              ].map((principle, idx) => (
                <div key={idx} className="space-y-6 group">
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-ink/20">01.{idx + 1}</span>
                    <div className="h-px w-8 bg-ink/10 group-hover:w-12 transition-all duration-500" />
                  </div>
                  <div>
                    <h3 className="text-3xl mb-2">
                       <PhilosophicalTerm term={principle.title} definition={principle.definition} />
                    </h3>
                    <p className="text-[10px] uppercase tracking-widest text-ink/40 mb-4">{principle.subtitle}</p>
                    <p className="text-sm font-light text-ink/60 leading-relaxed md:pr-4">
                      {principle.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="text-center pt-10">
              <a href="#" className="inline-flex items-center gap-4 text-[10px] uppercase tracking-widest font-semibold hover:gap-6 transition-all duration-500 text-ink/80 group">
                Download the Manifesto <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </a>
            </div>
          </div>
        </section>

        {/* Foundational Practices Grid */}
        <section className="py-40 px-8 bg-ink/[0.02]" id="practices">
          <div className="max-w-7xl mx-auto">
            <div className="mb-24 flex flex-col md:flex-row md:items-end justify-between gap-10">
               <div className="space-y-6">
                 <span className="text-[10px] uppercase tracking-[0.3em] text-ink/40 block">02 / Modern Toolkit</span>
                 <h2 className="text-4xl md:text-6xl text-ink">Foundational Practices</h2>
               </div>
               <p className="text-ink/50 max-w-xs font-light text-sm italic">
                 Daily rituals designed for clarity, focus, and emotional resilience.
               </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-0.5 bg-ink/10">
              {[
                { title: 'Stoic Stillness', desc: 'Premeditation and perspective shifting.' },
                { title: 'The Socratic Journal', desc: 'Living the examined life through inquiry.' },
                { title: 'Arête Training', desc: 'Structured habit formation for character.' },
                { title: 'Deep Solitude', desc: 'Reclaiming the self in a noisy world.' },
                { title: 'Mindful Presence', desc: 'The architecture of focused awareness.' },
                { title: 'Virtue Ethics', desc: 'Navigating complex decisions with clarity.' },
              ].map((item, i) => (
                <div key={i} className="bg-base p-12 aspect-square flex flex-col justify-between group hover:bg-base transition-colors duration-500">
                  <span className="text-[10px] font-mono text-ink/20">0{i + 1}</span>
                  <div className="space-y-4">
                    <h3 className="text-2xl group-hover:italic transition-all duration-500">{item.title}</h3>
                    <p className="text-xs text-ink/40 leading-relaxed opacity-0 group-hover:opacity-100 transition-all duration-700 translate-y-4 group-hover:translate-y-0">
                      {item.desc}
                    </p>
                  </div>
                  <div className="w-8 h-px bg-ink/10 group-hover:w-full transition-all duration-700" />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Focus Practice Section (The Zen Memory Game) */}
        <section className="py-40 px-8 bg-base border-y border-ink/5" id="focus">
          <div className="max-w-7xl mx-auto">
             <header className="mb-24 flex flex-col md:flex-row md:items-end justify-between gap-12">
                <div className="space-y-6">
                   <span className="text-terra font-black uppercase tracking-[0.4em] text-xs">Pillar 07 // Attention</span>
                   <h2 className="text-6xl md:text-8xl font-black text-ink leading-tight">Focus <br /> Practice.</h2>
                   <p className="text-ink/50 max-w-sm font-light text-sm italic">
                     Cultivating presence through the matching of forms. A test of cognitive clarity.
                   </p>
                </div>
                
                <div className="flex flex-col gap-6">
                   <div className="flex items-center gap-4 bg-ink/5 p-4 border border-ink/10">
                      <div className="text-[10px] uppercase tracking-widest font-black text-ink/40">Difficulty</div>
                      <div className="flex gap-2">
                        {(['easy', 'medium', 'hard'] as const).map(lev => (
                          <button
                            key={lev}
                            onClick={() => setDifficulty(lev)}
                            className={`px-4 py-2 text-[10px] uppercase tracking-widest font-black transition-all ${
                              difficulty === lev ? 'bg-ink text-base' : 'bg-transparent text-ink/40 hover:text-ink'
                            }`}
                          >
                            {lev}
                          </button>
                        ))}
                      </div>
                   </div>
                   
                   <div className="grid grid-cols-3 gap-4">
                      {['easy', 'medium', 'hard'].map(lev => (
                        <div key={lev} className="text-center">
                           <span className="text-[8px] uppercase tracking-widest text-ink/30 block mb-1">{lev} best</span>
                           <span className="text-xs font-mono font-bold text-ink">
                             {bestTimes[lev] ? `${bestTimes[lev]}s` : '---'}
                           </span>
                        </div>
                      ))}
                   </div>
                </div>
             </header>

             <div className="grid grid-cols-1 lg:grid-cols-2 gap-24 items-start">
                {/* Game Area */}
                <div className="space-y-8">
                   {gameStatus === 'idle' || gameStatus === 'finished' ? (
                     <div className="aspect-square bg-ink/5 border-2 border-dashed border-ink/20 flex flex-col items-center justify-center p-12 text-center space-y-8">
                        <div className="space-y-4">
                           <h3 className="text-3xl font-serif italic text-ink">
                             {gameStatus === 'finished' ? 'Practice Complete' : 'Enter the Flow State'}
                           </h3>
                           {gameStatus === 'finished' && (
                             <p className="text-5xl font-mono text-terra font-black">
                               {formatTime(gameTime)}s
                             </p>
                           )}
                           <p className="text-sm text-ink/40 max-w-xs mx-auto">
                             Clear your mind. Match the sacred symbols. 
                             Master your attention.
                           </p>
                        </div>
                        <button 
                          onClick={initializeGame}
                          className="px-12 py-5 bg-ink text-base text-[10px] uppercase tracking-[0.3em] font-black hover:bg-terra transition-colors"
                        >
                          {gameStatus === 'finished' ? 'Practice Again' : 'Begin Practice'}
                        </button>
                     </div>
                   ) : (
                     <div className="space-y-8">
                        <div className="flex justify-between items-end border-b-2 border-ink pb-4">
                           <div className="flex flex-col">
                              <span className="text-[10px] uppercase tracking-widest text-ink/40">Current Focus</span>
                              <span className="text-4xl font-mono font-black text-ink">{formatTime(gameTime)}s</span>
                           </div>
                           <button 
                             onClick={() => {
                               if (timerRef.current) clearInterval(timerRef.current);
                               setGameStatus('idle');
                             }}
                             className="text-[10px] uppercase tracking-widest text-terra font-black hover:underline"
                           >
                             Abort
                           </button>
                        </div>
                        <motion.div 
                          initial="hidden"
                          animate="visible"
                          variants={{
                            visible: { transition: { staggerChildren: 0.05 } }
                          }}
                          className={`grid gap-4 ${
                            difficulty === 'easy' ? 'grid-cols-4' : difficulty === 'medium' ? 'grid-cols-4' : 'grid-cols-6'
                          }`}
                        >
                           {cards.map((card, i) => (
                             <motion.button
                               key={i}
                               variants={{
                                 hidden: { opacity: 0, scale: 0.8 },
                                 visible: { opacity: 1, scale: 1 }
                               }}
                               whileHover={!flippedCards.includes(i) && !matchedCards.includes(i) ? { scale: 1.05, y: -2 } : {}}
                               whileTap={!flippedCards.includes(i) && !matchedCards.includes(i) ? { scale: 0.95 } : {}}
                               onClick={() => handleCardClick(i)}
                               style={{ perspective: "1000px" }}
                               className={`aspect-square flex items-center justify-center relative transition-colors duration-500 rounded-none border-2 ${
                                 matchedCards.includes(i) 
                                   ? 'bg-sage/10 border-sage/50 shadow-[0_0_15px_-5px_var(--color-sage)]' 
                                   : 'bg-ink border-ink'
                               }`}
                             >
                               <motion.div
                                 animate={{ 
                                   rotateY: flippedCards.includes(i) || matchedCards.includes(i) ? 0 : 180,
                                   scale: matchedCards.includes(i) ? [1, 1.1, 1] : 1
                                 }}
                                 transition={{ 
                                   rotateY: { duration: 0.4, ease: "easeOut" },
                                   scale: { duration: 0.5, times: [0, 0.5, 1] }
                                 }}
                                 style={{ transformStyle: "preserve-3d" }}
                                 className="w-full h-full relative"
                               >
                                 {/* Front (Icon) */}
                                 <div 
                                   className={`absolute inset-0 flex items-center justify-center bg-white ${matchedCards.includes(i) ? 'bg-sage/5' : ''}`}
                                   style={{ backfaceVisibility: "hidden" }}
                                 >
                                   <div className={`text-ink ${matchedCards.includes(i) ? 'text-sage/60' : ''}`}>
                                     {Icons[card.icon as keyof typeof Icons]()}
                                   </div>
                                 </div>

                                 {/* Back (Cover) */}
                                 <div 
                                   className="absolute inset-0 flex items-center justify-center bg-ink shadow-inner overflow-hidden" 
                                   style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
                                 >
                                    <div className="w-1.5 h-1.5 bg-white/10 rounded-full blur-[1px]" />
                                    <div className="absolute inset-2 border border-white/5" />
                                 </div>
                               </motion.div>
                             </motion.button>
                           ))}
                        </motion.div>
                     </div>
                   )}
                </div>

                {/* Instructions / Lore */}
                <div className="lg:sticky lg:top-32 space-y-12">
                   <div className="space-y-6">
                      <h4 className="text-sm font-black uppercase tracking-widest text-ink border-b border-ink/10 pb-4">Cognitive Resilience</h4>
                      <p className="text-sm text-ink/60 leading-relaxed">
                         In the tradition of <span className="italic">Mushin</span>, focus is not a state of tension, but a state of effortless flow. This practice serves to calibrate your sensory gate.
                      </p>
                   </div>
                   
                   <div className="space-y-8">
                      <div className="flex gap-6 items-start">
                         <div className="w-10 h-10 bg-ink/5 flex items-center justify-center shrink-0">
                            <span className="text-[10px] font-black">壱</span>
                         </div>
                         <div className="space-y-2">
                            <h5 className="text-xs font-black uppercase tracking-widest">Select Cards</h5>
                            <p className="text-[10px] text-ink/40 leading-relaxed uppercase tracking-tight font-medium">Turn over two cards to find matching Zen symbols.</p>
                         </div>
                      </div>
                      <div className="flex gap-6 items-start">
                         <div className="w-10 h-10 bg-ink/5 flex items-center justify-center shrink-0">
                            <span className="text-[10px] font-black">弐</span>
                         </div>
                         <div className="space-y-2">
                            <h5 className="text-xs font-black uppercase tracking-widest">Form Pairs</h5>
                            <p className="text-[10px] text-ink/40 leading-relaxed uppercase tracking-tight font-medium">Consecutive matches maintain the flow state bonus.</p>
                         </div>
                      </div>
                      <div className="flex gap-6 items-start">
                         <div className="w-10 h-10 bg-ink/5 flex items-center justify-center shrink-0">
                            <span className="text-[10px] font-black">参</span>
                         </div>
                         <div className="space-y-2">
                            <h5 className="text-xs font-black uppercase tracking-widest">Achieve Mastery</h5>
                            <p className="text-[10px] text-ink/40 leading-relaxed uppercase tracking-tight font-medium">Best times are saved to your lineage (Firestore profile).</p>
                         </div>
                      </div>
                   </div>

                   <div className="p-8 bg-sage/5 border border-sage/20">
                      <p className="text-xs italic text-sage/70 font-medium">
                        "Concentration is the root of all human excellence."
                      </p>
                   </div>
                </div>
             </div>
          </div>
        </section>

        {/* Mastery Journal Section */}
        <section className="py-40 px-8 relative bg-forest" id="journal">
          <div className="max-w-7xl mx-auto relative z-10">
            <header className="mb-24 flex flex-col md:flex-row md:items-end justify-between gap-12 text-white">
              <div className="space-y-6">
                 <span className="text-saffron font-black uppercase tracking-[0.4em] text-xs">The Work of the Soul</span>
                 <h2 className="text-6xl md:text-[8rem] font-black leading-none uppercase tracking-tight">The Mastery <br /> Journal.</h2>
                 <div className="mt-8 flex flex-col gap-2">
                   <span className="text-[10px] uppercase tracking-widest font-black text-white/40">Blueprint Configuration</span>
                   <button 
                     onClick={() => setIsEditingPrompts(!isEditingPrompts)}
                     className={`group relative px-6 py-4 border-2 transition-all duration-300 flex items-center justify-between gap-8 max-w-fit ${
                       isEditingPrompts 
                         ? 'bg-saffron border-saffron text-ink' 
                         : 'bg-white/5 border-white/10 text-white/80 hover:border-white/40 hover:text-white'
                     }`}
                   >
                     <div className="flex items-center gap-4">
                       <div className={`w-10 h-5 rounded-full relative p-1 transition-colors ${isEditingPrompts ? 'bg-ink/10' : 'bg-white/10'}`}>
                         <motion.div 
                           className={`w-3 h-3 rounded-full shadow-sm ${isEditingPrompts ? 'bg-ink' : 'bg-white'}`}
                           animate={{ x: isEditingPrompts ? 20 : 0 }}
                           transition={{ type: "spring", stiffness: 500, damping: 30 }}
                         />
                       </div>
                       <span className="text-[10px] uppercase tracking-[2px] font-black">
                         {isEditingPrompts ? 'Lock Structure' : 'Edit Structure'}
                       </span>
                     </div>
                     <div className={`transition-all duration-300 ${isEditingPrompts ? 'scale-110' : 'opacity-40 group-hover:opacity-100'}`}>
                       {isEditingPrompts ? <Lock size={14} /> : <Unlock size={14} />}
                     </div>
                   </button>
                 </div>
              </div>
              
              <div className="w-full md:w-96 space-y-6">
                 <div className="flex justify-between items-end">
                    <span className="text-xs uppercase tracking-[0.3em] font-black text-white/40">Flourishing Progress</span>
                    <span className="text-4xl font-serif italic text-white font-black">{Math.round(getMasteryProgress())}%</span>
                 </div>
                 <div className="h-4 bg-white/5 rounded-none border-2 border-white relative overflow-hidden">
                    <motion.div 
                      key="mastery-bar-v2"
                      initial={{ width: 0 }}
                      animate={{ width: `${getMasteryProgress()}%` }}
                      className="absolute inset-0 bg-saffron"
                      transition={{ type: "spring", stiffness: 30, damping: 15 }}
                    />
                 </div>
              </div>
            </header>

            <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-0 border-2 border-white bg-white ${isEditingPrompts ? 'ring-8 ring-saffron/20' : ''}`}>
              {PILLARS_CONFIG.map((pillar) => (
                <div 
                  key={pillar.id}
                  className={`group relative p-10 border-b-2 last:border-b-0 md:border-r-2 md:even:border-r-0 lg:even:border-r-2 lg:nth-3:border-r-0 border-ink transition-all duration-500 ${isEditingPrompts ? 'bg-base' : 'hover:bg-base'}`}
                >
                  <div className={`absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity ${pillar.color}`} />
                  {isEditingPrompts && (
                    <div className="absolute inset-2 border-2 border-dashed border-terra/10 pointer-events-none" />
                  )}
                  
                  <div className="relative z-10 space-y-10">
                    <div className="flex justify-between items-center">
                       <div className="p-3 bg-ink text-base rounded-none shadow-[4px_4px_0px_0px_rgba(231,111,81,0.5)]">
                          {Icons[pillar.icon as keyof typeof Icons]()}
                       </div>
                       <span className="text-[10px] uppercase tracking-[0.3em] font-black text-ink/30 italic">{pillar.title}</span>
                    </div>

                    <div className="space-y-4">
                      <AnimatePresence mode="wait">
                        {isEditingPrompts ? (
                          <motion.div 
                            key="edit-prompt"
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            className="space-y-4 pt-4 border-t border-ink/5"
                          >
                             <div className="flex items-center gap-2 mb-2">
                               <Edit size={10} className="text-terra" />
                               <label className="text-[10px] uppercase tracking-widest font-black text-terra">Refine Inquiry Blueprint</label>
                             </div>
                             <textarea 
                               value={(customPrompts as any)[pillar.id]}
                               onChange={(e) => updatePrompt(pillar.id, e.target.value)}
                               className="w-full bg-ink/5 border-2 border-ink/10 focus:border-terra p-4 text-xl font-black text-ink leading-tight uppercase tracking-tight resize-none min-h-[120px] outline-none transition-all"
                               placeholder="Enter your custom question here..."
                             />
                             <div className="flex items-center gap-2">
                               <div className="w-1 h-1 bg-terra rounded-full animate-pulse" />
                               <span className="text-[8px] uppercase tracking-widest text-ink/30 font-bold">Autosaving structure...</span>
                             </div>
                          </motion.div>
                        ) : (
                          <motion.h3 
                            key="view-prompt"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="text-2xl font-black leading-tight text-ink uppercase tracking-tight"
                          >
                            {(customPrompts as any)[pillar.id]}
                          </motion.h3>
                        )}
                      </AnimatePresence>
                      
                      {!isEditingPrompts && (
                        <textarea 
                          value={(pillars as any)[pillar.id]}
                          onChange={(e) => updatePillar(pillar.id, e.target.value)}
                          placeholder="Write your reflection..."
                          className="w-full bg-transparent border-none focus:ring-0 p-0 text-lg font-bold text-ink/80 resize-none min-h-[160px] placeholder:italic placeholder:opacity-20 leading-relaxed"
                          onBlur={handleSave}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-20 flex flex-col md:flex-row items-center justify-between gap-10">
               <p className="text-white/40 text-xs uppercase tracking-widest font-black max-w-sm">
                 {user 
                   ? "Encrypted persistence active. Your soul's work is protected by the clouds." 
                   : "Guest mode active. Data is stored locally in your browser. Login to persist across devices."}
               </p>
               <div className="flex items-center gap-6">
                 {!user && (
                    <button 
                      onClick={handleLogin}
                      className="px-8 py-6 border-2 border-white text-white font-black uppercase text-xl tracking-widest transition-all active:scale-95 hover:bg-white hover:text-forest"
                    >
                      Login to Sync
                    </button>
                 )}
                 <button 
                   onClick={handleSave}
                   disabled={saveStatus === 'saving'}
                    className={`px-12 py-6 bg-white text-forest font-black uppercase text-2xl tracking-widest transition-all active:scale-95 shadow-[8px_8px_0px_0px_rgba(255,255,255,0.1)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 flex items-center justify-center gap-4 ${saveStatus === 'saving' ? 'opacity-70 cursor-wait' : ''}`}
                 >
                   {saveStatus === 'saving' && <Loader2 className="animate-spin" size={24} />}
                   {saveStatus === 'idle' ? 'Force Sync' : saveStatus === 'saving' ? 'Syncing...' : 'Success'} 
                 </button>
                 <AnimatePresence>
                   {saveStatus === 'saved' && (
                     <motion.div 
                       initial={{ opacity: 0, x: -10 }}
                       animate={{ opacity: 1, x: 0 }}
                       exit={{ opacity: 0 }}
                       className="text-white bg-white/10 p-4"
                     >
                       <SuccessCheck size={24} />
                     </motion.div>
                   )}
                 </AnimatePresence>
               </div>
            </div>

            {/* Global Success Notification */}
            <AnimatePresence>
              {showGlobalSuccess && (
                <motion.div 
                  initial={{ opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[100] bg-ink text-base px-10 py-6 flex items-center gap-6 shadow-[20px_20px_0px_0px_rgba(13,27,42,0.05)] border border-white/10"
                >
                  <div className="text-terra bg-white/10 p-2 rounded-sm">
                    <SuccessCheck size={20} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-[0.4em] font-black leading-none mb-1">Persistence Confirmed</span>
                    <span className="text-sm font-serif italic opacity-60">Your path is carved in stone.</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Flourishing Quote Section */}
        <section className="py-60 px-8 relative bg-base overflow-hidden" id="quote">
           <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
             <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_50%,rgba(13,27,42,0.1)_0%,transparent_50%)]" />
           </div>
           
           <motion.div 
             initial={{ opacity: 0, scale: 0.98 }}
             whileInView={{ opacity: 1, scale: 1 }}
             viewport={{ once: true }}
             transition={{ duration: 1.5, ease: [0.19, 1, 0.22, 1] }}
             className="max-w-5xl mx-auto text-center"
           >
             <div className="inline-block w-16 h-1 bg-ink mb-20" />
             
             <blockquote className="text-5xl md:text-8xl font-serif leading-[1.05] text-ink font-black italic mb-16 tracking-tight">
               "The path of eudaimonia is not found in the ease of the shore, but in the strength of the sails."
             </blockquote>
             
             <div className="flex flex-col items-center gap-6">
                <div className="w-px h-12 bg-ink/10" />
                <cite className="text-[12px] uppercase tracking-[0.6em] text-ink font-black not-italic">
                  Flourishing // Core Philosophy
                </cite>
             </div>
           </motion.div>
        </section>

        {/* Join Section */}
        <section className="py-40 px-8 border-t border-ink/5" id="join">
          <div className="max-w-4xl mx-auto text-center space-y-16">
             <h2 className="text-5xl md:text-7xl text-ink">Join the Flourishing.</h2>
             <div className="flex flex-col md:flex-row items-center justify-center gap-8">
               <button className="px-12 py-5 border border-ink/10 text-ink text-[10px] uppercase tracking-widest hover:border-ink transition-colors duration-500">
                  Learn More
               </button>
               <button className="px-12 py-5 bg-ink text-base text-[10px] uppercase tracking-widest hover:bg-ink-muted transition-colors duration-500">
                  Request Invitation
               </button>
             </div>
             <p className="text-[10px] text-ink/30 italic">
               Limited memberships available for the initial cohort.
             </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="py-20 px-8 border-t border-ink/5 text-ink/40">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-10">
          <div className="text-[10px] tracking-widest flex items-center gap-4">
             <span className="font-serif italic text-sm text-ink/60">e.</span>
             © {new Date().getFullYear()} EUDAIMONIA
          </div>
          <div className="flex gap-8 text-[10px] tracking-widest uppercase">
            <a href="#" className="hover:text-ink transition-colors">Privacy</a>
            <a href="#" className="hover:text-ink transition-colors">Terms</a>
            <a href="#" className="hover:text-ink transition-colors">Contact</a>
          </div>
          <div className="text-[10px] italic">
            Cultivating the art of living.
          </div>
        </div>
      </footer>
    </div>
  );
}

