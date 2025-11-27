'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import html2canvas from 'html2canvas';

// ------------------------------------------------------------------
// CONFIGURATION
// ------------------------------------------------------------------
const GEMINI_API_KEY = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

// ------------------------------------------------------------------
// TYPES
// ------------------------------------------------------------------
interface Persona {
  id: string;
  name: string;
  age: string;
  location: string;
  role: string;
  bio: string;
  core_emotion: string;
  initial_message: string;
  struggle?: string; // Added for Give Mode
}

interface Message {
  sender: 'user' | 'persona';
  text: string;
}

// ------------------------------------------------------------------
// COMPONENT
// ------------------------------------------------------------------
export default function Home() {
  const [mode, setMode] = useState<'seek' | 'give'>('seek'); // 'seek' = Original, 'give' = Tinder for Kindness

  // SEEK MODE STATE
  const [step, setStep] = useState<'input' | 'searching' | 'selection' | 'connecting' | 'chat'>('input');
  const [struggle, setStruggle] = useState('');
  const [searchStatus, setSearchStatus] = useState('Listening to the world...');
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null);
  const [chatHistory, setChatHistory] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // GIVE MODE STATE
  const [cards, setCards] = useState<Persona[]>([]);
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [showGiveInput, setShowGiveInput] = useState(false);
  const [giveMessage, setGiveMessage] = useState('');
  const [futureFlash, setFutureFlash] = useState('');
  const [loadingCards, setLoadingCards] = useState(false);

  // GLOBAL STATE
  const [themeColor, setThemeColor] = useState('from-slate-900 to-slate-950');
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const [globeDots, setGlobeDots] = useState<{ top: string, left: string, delay: string }[]>([]);

  // Initialize random globe dots on client only to prevent hydration mismatch
  useEffect(() => {
    setGlobeDots([...Array(8)].map(() => ({
      top: `${Math.random() * 80 + 10}%`,
      left: `${Math.random() * 80 + 10}%`,
      delay: `${Math.random() * 2}s`
    })));
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory, isTyping]);

  // Load initial cards for Give Mode
  useEffect(() => {
    if (mode === 'give' && cards.length === 0) {
      fetchCards();
    }
  }, [mode]);

  const getThemeForEmotion = (emotion: string) => {
    const e = emotion.toLowerCase();
    if (e.includes('ang') || e.includes('frust') || e.includes('rag')) return 'from-red-950 to-slate-950';
    if (e.includes('sad') || e.includes('lone') || e.includes('grie')) return 'from-blue-950 to-slate-950';
    if (e.includes('anx') || e.includes('fear') || e.includes('worr')) return 'from-indigo-950 to-slate-950';
    if (e.includes('joy') || e.includes('hap') || e.includes('hope')) return 'from-amber-950 to-slate-950';
    if (e.includes('lov') || e.includes('pass')) return 'from-rose-950 to-slate-950';
    return 'from-slate-900 to-slate-950'; // Default
  };

  // ------------------------------------------------------------------
  // SEEK MODE LOGIC
  // ------------------------------------------------------------------
  const findConnection = async () => {
    if (!struggle.trim()) return alert("Please share what is on your heart first.");
    if (!GEMINI_API_KEY) return alert("Please configure your NEXT_PUBLIC_GEMINI_API_KEY in the .env.local file.");

    setStep('searching');

    const statuses = [
      "Scanning emotional frequencies...",
      "Listening to heartbeats in Tokyo...",
      "Searching quiet rooms in Paris...",
      "Feeling the silence in New York...",
      "Connecting with souls in Mumbai...",
      "Weaving the invisible thread..."
    ];

    let statusIndex = 0;
    const statusInterval = setInterval(() => {
      setSearchStatus(statuses[statusIndex % statuses.length]);
      statusIndex++;
    }, 1500);

    try {
      const systemPrompt = `You are an engine of empathy. The user will send a personal struggle.
      You must create 3 DISTINCT personas from different parts of the world, different ages, and genders.
      They must all be feeling the EXACT same core emotion as the user.

      Output a JSON object with a "personas" array. Each persona must have:
      - id: unique string
      - name: string
      - age: string
      - location: string
      - role: string
      - bio: A one-sentence poetic description.
      - core_emotion: The identified emotion (one word).
      - initial_message: A deep, empathetic opening line.

      DO NOT output markdown. Output ONLY raw JSON.`;

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt + "\n\nUser Struggle: " + struggle }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });

      const data = await response.json();
      clearInterval(statusInterval);

      if (data.error) throw new Error(data.error.message);

      const rawText = data.candidates[0].content.parts[0].text;
      const parsedResult = JSON.parse(rawText);

      setPersonas(parsedResult.personas);

      // Update theme based on first persona's emotion (shared emotion)
      if (parsedResult.personas.length > 0) {
        setThemeColor(getThemeForEmotion(parsedResult.personas[0].core_emotion));
      }

      setStep('selection');

    } catch (err: any) {
      clearInterval(statusInterval);
      console.error(err);
      alert("The thread broke. Please try again.");
      setStep('input');
    }
  };

  const handleSelectPersona = (persona: Persona) => {
    setSelectedPersona(persona);
    setStep('connecting');
    setTimeout(() => {
      setChatHistory([{ sender: 'persona', text: persona.initial_message }]);
      setStep('chat');
    }, 3000);
  };

  const sendMessage = async () => {
    if (!chatInput.trim() || !selectedPersona) return;

    const userMsg = chatInput;
    setChatHistory(prev => [...prev, { sender: 'user', text: userMsg }]);
    setChatInput('');
    setIsTyping(true);

    try {
      const chatPrompt = `You are playing the role of ${selectedPersona.name}, a ${selectedPersona.age} ${selectedPersona.role} from ${selectedPersona.location}.
      You are currently feeling "${selectedPersona.core_emotion}".
      The user just said: "${userMsg}".
      Your previous message was: "${chatHistory[chatHistory.length - 1]?.text || selectedPersona.initial_message}".

      Respond to the user naturally, empathetically, and staying strictly in character.
      Keep the response relatively short (2-3 sentences) and conversational.`;

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: chatPrompt }] }]
        })
      });

      const data = await response.json();
      const reply = data.candidates[0].content.parts[0].text;

      setChatHistory(prev => [...prev, { sender: 'persona', text: reply }]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsTyping(false);
    }
  };

  const captureMoment = async () => {
    const element = document.getElementById('chat-interface');
    if (element) {
      try {
        const canvas = await html2canvas(element, {
          backgroundColor: '#020617', // Force dark background
          scale: 2
        });
        const link = document.createElement('a');
        link.download = `invisible-thread-${selectedPersona?.name}.png`;
        link.href = canvas.toDataURL();
        link.click();
      } catch (err) {
        console.error("Capture failed", err);
      }
    }
  };

  // ------------------------------------------------------------------
  // GIVE MODE LOGIC
  // ------------------------------------------------------------------
  const fetchCards = async () => {
    setLoadingCards(true);
    try {
      const systemPrompt = `Generate 5 diverse personas from around the world who are going through a difficult time.
      Output a JSON object with a "personas" array. Each persona must have:
      - id: unique string
      - name: string
      - age: string
      - location: string
      - struggle: A deep, specific personal struggle (e.g. "Feeling lonely in a crowded city", "Worried about failing my children").
      - bio: Short context.

      DO NOT output markdown. Output ONLY raw JSON.`;

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });

      const data = await response.json();

      if (data.error) {
        console.error("Gemini API Error:", data.error);
        return; // Stop execution
      }

      if (!data.candidates || !data.candidates[0]) {
        console.error("No candidates returned:", data);
        return;
      }

      const rawText = data.candidates[0].content.parts[0].text;
      const parsedResult = JSON.parse(rawText);
      setCards(parsedResult.personas);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingCards(false);
    }
  };

  const handleSwipe = (direction: 'left' | 'right') => {
    if (direction === 'left') {
      // Skip
      setActiveCardIndex(prev => prev + 1);
    } else {
      // Message
      setShowGiveInput(true);
    }
  };

  const sendHope = async () => {
    if (!giveMessage.trim()) return;

    const currentCard = cards[activeCardIndex];
    setShowGiveInput(false);
    setFutureFlash('Generating vision...');

    try {
      const prompt = `The user sent the message '${giveMessage}' to a persona named ${currentCard.name} who is struggling with: '${currentCard.struggle}'.
      Generate a 2-sentence 'Future Flash' describing specifically how these words positively changed that person's day or actions.
      Make it magical and impactful.`;

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      });

      const data = await response.json();

      if (data.error) {
        console.error("Gemini API Error:", data.error);
        throw new Error(data.error.message);
      }

      if (!data.candidates || !data.candidates[0]) {
        throw new Error("No response generated");
      }

      const flash = data.candidates[0].content.parts[0].text;
      setFutureFlash(flash);
    } catch (err) {
      console.error(err);
      setFutureFlash('Your words traveled far, but the vision is cloudy. Trust that they landed.');
    }
  };

  const closeFutureFlash = () => {
    setFutureFlash('');
    setGiveMessage('');
    setActiveCardIndex(prev => prev + 1);
  };

  // ------------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------------
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 relative overflow-hidden bg-black">

      {/* Background Image */}
      <div
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat transition-opacity duration-[2000ms]"
        style={{
          backgroundImage: "url('/landing-bg.png')",
          opacity: 0.6
        }}
      />

      {/* Emotional Gradient Overlay */}
      <div
        className={`absolute inset-0 z-0 bg-gradient-to-br ${mode === 'give' ? 'from-emerald-950/90 via-slate-900/90 to-indigo-950/90' : themeColor} transition-colors duration-[2000ms] opacity-80 mix-blend-overlay`}
      />

      {/* Darkening layer for readability */}
      <div className="absolute inset-0 z-0 bg-black/40" />

      {/* Mode Switcher */}
      <div className="fixed top-6 left-6 z-50 flex gap-4">
        <button
          onClick={() => setMode('seek')}
          className={`text-xs uppercase tracking-widest px-4 py-2 rounded-full border transition-all ${mode === 'seek' ? 'bg-white text-black border-white' : 'text-white/50 border-white/10 hover:border-white/30'}`}
        >
          Seek Connection
        </button>
        <button
          onClick={() => setMode('give')}
          className={`text-xs uppercase tracking-widest px-4 py-2 rounded-full border transition-all ${mode === 'give' ? 'bg-white text-black border-white' : 'text-white/50 border-white/10 hover:border-white/30'}`}
        >
          Give Hope
        </button>
      </div>

      {/* Main Content */}
      <main className="w-full max-w-4xl relative z-10 flex flex-col items-center min-h-[80vh] justify-center">

        {/* SEEK MODE */}
        {mode === 'seek' && (
          <>
            {/* Header */}
            <AnimatePresence>
              {(step === 'input' || step === 'searching' || step === 'selection') && (
                <motion.div
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="text-center space-y-4 mb-12"
                >
                  <h1 className="text-5xl md:text-7xl font-light tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-white to-white/60 drop-shadow-lg">
                    The Invisible Thread
                  </h1>
                </motion.div>
              )}
            </AnimatePresence>

            {/* INPUT PHASE */}
            {step === 'input' && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="w-full max-w-2xl"
              >
                <div className="glass-panel rounded-2xl p-8 space-y-8">
                  <div className="space-y-2">
                    <label className="block text-sm uppercase tracking-widest text-indigo-300/50 font-semibold">
                      Share your burden
                    </label>
                    <textarea
                      rows={4}
                      value={struggle}
                      onChange={(e) => setStruggle(e.target.value)}
                      className="w-full bg-transparent border-b border-white/10 text-xl md:text-2xl font-light text-white placeholder-white/20 focus:outline-none focus:border-indigo-500/50 transition-colors resize-none py-4"
                      placeholder="What is weighing on your heart today?"
                    />
                  </div>
                  <div className="flex justify-center pt-4">
                    <button onClick={findConnection} className="glow-button px-10 py-4 rounded-full bg-indigo-900/30 border border-indigo-500/30 text-indigo-100 font-light tracking-widest uppercase text-sm hover:bg-indigo-800/40 hover:text-white transition-all">
                      Find Connection
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SEARCHING PHASE (GLOBE) */}
            {step === 'searching' && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="flex flex-col items-center space-y-12"
              >
                <div className="globe-container">
                  <div className="globe">
                    {/* Decorative rings for holographic effect */}
                    <div className="globe-ring w-[120%] h-[120%] border-dashed opacity-30 animate-spin-slow"></div>
                    <div className="globe-ring w-[140%] h-[140%] border-dotted opacity-20 animate-spin-slow" style={{ animationDirection: 'reverse' }}></div>

                    {/* Random dots representing people */}
                    {globeDots.map((dot, i) => (
                      <div
                        key={i}
                        className="globe-dot animate-pulse"
                        style={{
                          top: dot.top,
                          left: dot.left,
                          animationDelay: dot.delay
                        }}
                      ></div>
                    ))}
                  </div>
                </div>
                <p className="text-indigo-200/80 font-light tracking-widest text-lg animate-pulse text-center">
                  {searchStatus}
                </p>
              </motion.div>
            )}

            {/* SELECTION PHASE */}
            {step === 'selection' && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="w-full space-y-8"
              >
                <h2 className="text-center text-2xl font-light text-white/80">We found 3 souls feeling just like you.</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {personas.map((p, i) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.2 }}
                      className="glass-panel p-6 rounded-xl hover:bg-white/5 transition-all cursor-pointer group flex flex-col justify-between"
                      onClick={() => handleSelectPersona(p)}
                    >
                      <div className="space-y-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="text-xl font-medium text-white">{p.name}</h3>
                            <p className="text-xs text-indigo-300 uppercase tracking-wider">{p.location}</p>
                          </div>
                          <span className="text-xs bg-white/10 px-2 py-1 rounded text-white/70">{p.age}</span>
                        </div>
                        <p className="text-sm text-gray-400 italic">"{p.bio}"</p>
                        <div className="pt-4 border-t border-white/5">
                          <p className="text-xs text-white/30 uppercase tracking-widest mb-1">Role</p>
                          <p className="text-sm text-gray-300">{p.role}</p>
                        </div>
                      </div>
                      <div className="mt-6 pt-4 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="text-xs uppercase tracking-widest text-indigo-400 border-b border-indigo-400 pb-1">Connect</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* CONNECTING PHASE */}
            {step === 'connecting' && selectedPersona && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="flex flex-col items-center space-y-8"
              >
                <div className="relative w-32 h-32">
                  <div className="absolute inset-0 border-t-2 border-indigo-500 rounded-full animate-spin"></div>
                  <div className="absolute inset-2 border-r-2 border-purple-500 rounded-full animate-spin" style={{ animationDirection: 'reverse', animationDuration: '2s' }}></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-2xl animate-pulse">✨</span>
                  </div>
                </div>
                <div className="text-center space-y-2">
                  <h3 className="text-2xl font-light text-white">Connecting you with {selectedPersona.name}...</h3>
                  <p className="text-indigo-300/50 text-sm uppercase tracking-widest">Establishing secure emotional link</p>
                </div>
              </motion.div>
            )}

            {/* CHAT PHASE */}
            {step === 'chat' && selectedPersona && (
              <motion.div
                id="chat-interface"
                initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                className="w-full h-[80vh] max-h-[800px] glass-panel rounded-2xl flex flex-col overflow-hidden border border-indigo-500/20"
              >
                {/* Chat Header */}
                <div className="p-6 border-b border-white/5 flex justify-between items-center bg-black/20">
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold">
                      {selectedPersona.name[0]}
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-white">{selectedPersona.name}</h3>
                      <p className="text-xs text-indigo-300/60 flex items-center gap-2">
                        <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                        Online from {selectedPersona.location}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <button onClick={captureMoment} className="text-xs text-white/30 hover:text-white uppercase tracking-widest">
                      📸 Save
                    </button>
                    <button onClick={() => setStep('input')} className="text-xs text-white/30 hover:text-white uppercase tracking-widest">
                      Leave
                    </button>
                  </div>
                </div>

                {/* Chat Messages */}
                <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth">
                  {chatHistory.map((msg, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                      className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[80%] p-4 rounded-2xl text-sm md:text-base leading-relaxed ${msg.sender === 'user'
                        ? 'bg-indigo-600/20 text-white rounded-br-none border border-indigo-500/30'
                        : 'bg-white/5 text-gray-200 rounded-bl-none border border-white/5'
                        }`}>
                        {msg.text}
                      </div>
                    </motion.div>
                  ))}
                  {isTyping && (
                    <div className="flex justify-start">
                      <div className="bg-white/5 px-4 py-3 rounded-2xl rounded-bl-none flex space-x-1">
                        <div className="w-2 h-2 bg-white/30 rounded-full animate-bounce" style={{ animationDelay: '0s' }}></div>
                        <div className="w-2 h-2 bg-white/30 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                        <div className="w-2 h-2 bg-white/30 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Chat Input */}
                <div className="p-4 bg-black/20 border-t border-white/5">
                  <div className="flex gap-4">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                      placeholder="Type a message..."
                      className="flex-1 bg-white/5 border border-white/10 rounded-full px-6 py-3 text-white placeholder-white/20 focus:outline-none focus:border-indigo-500/50 transition-all"
                    />
                    <button
                      onClick={sendMessage}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white w-12 h-12 rounded-full flex items-center justify-center transition-colors">
                      ➤
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </>
        )}

        {/* GIVE MODE (TINDER FOR KINDNESS) */}
        {mode === 'give' && (
          <div className="w-full flex flex-col items-center justify-center h-[80vh]">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-light text-white">Send a Ripple of Hope</h2>
              <p className="text-white/50 text-sm mt-2">Swipe Right to send kindness. Swipe Left to skip.</p>
            </div>

            <div className="relative w-full max-w-sm h-[500px] flex items-center justify-center">
              {loadingCards && cards.length === 0 && (
                <div className="loader-orb"></div>
              )}

              <AnimatePresence>
                {cards.slice(activeCardIndex, activeCardIndex + 3).reverse().map((card, index) => {
                  const isTop = index === cards.slice(activeCardIndex, activeCardIndex + 3).length - 1;
                  return (
                    <motion.div
                      key={card.id}
                      drag={isTop ? "x" : false}
                      dragConstraints={{ left: 0, right: 0 }}
                      onDragEnd={(e, { offset, velocity }) => {
                        const swipe = offset.x;
                        if (swipe > 100) handleSwipe('right');
                        else if (swipe < -100) handleSwipe('left');
                      }}
                      initial={{ scale: 0.9, y: 20, opacity: 0 }}
                      animate={{ scale: 1, y: 0, opacity: 1 }}
                      exit={{ x: 500, opacity: 0 }}
                      className="absolute w-full h-full glass-panel rounded-3xl p-8 flex flex-col justify-between border border-white/10 shadow-2xl cursor-grab active:cursor-grabbing bg-slate-950/90 backdrop-blur-xl"
                      style={{ zIndex: index }}
                    >
                      <div className="space-y-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="text-2xl font-medium text-white">{card.name}</h3>
                            <p className="text-sm text-indigo-300 uppercase tracking-wider">{card.location}</p>
                          </div>
                          <span className="text-xs bg-white/10 px-2 py-1 rounded text-white/70">{card.age}</span>
                        </div>
                        <div className="h-px bg-white/10 w-full my-4"></div>
                        <p className="text-lg text-white/90 font-light leading-relaxed">
                          "{card.struggle}"
                        </p>
                      </div>

                      <div className="flex justify-between items-center pt-8">
                        <div className="text-white/30 text-xs uppercase tracking-widest">Swipe Left to Skip</div>
                        <div className="text-emerald-400 text-xs uppercase tracking-widest font-bold">Swipe Right to Help</div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Input Modal for Message */}
              <AnimatePresence>
                {showGiveInput && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="absolute inset-0 z-50 glass-panel rounded-3xl p-8 flex flex-col justify-center space-y-6 bg-black/80 backdrop-blur-xl"
                  >
                    <h3 className="text-xl text-white font-light">Send hope to {cards[activeCardIndex]?.name}...</h3>
                    <textarea
                      value={giveMessage}
                      onChange={(e) => setGiveMessage(e.target.value)}
                      className="w-full h-32 bg-white/5 border border-white/10 rounded-xl p-4 text-white placeholder-white/30 focus:outline-none focus:border-emerald-500/50"
                      placeholder="Your words matter..."
                    />
                    <div className="flex gap-4">
                      <button onClick={() => setShowGiveInput(false)} className="flex-1 py-3 text-white/50 hover:text-white">Cancel</button>
                      <button onClick={sendHope} className="flex-1 py-3 bg-emerald-600/80 hover:bg-emerald-500 rounded-xl text-white font-medium">Send Light</button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Future Flash Overlay */}
              <AnimatePresence>
                {futureFlash && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
                  >
                    <div className="max-w-lg w-full glass-panel p-10 rounded-3xl border border-emerald-500/30 text-center space-y-8 relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-emerald-500 to-indigo-500"></div>
                      <h3 className="text-2xl text-emerald-300 font-light tracking-widest uppercase">Future Flash</h3>
                      <p className="text-xl md:text-2xl text-white font-light italic leading-relaxed">
                        "{futureFlash}"
                      </p>
                      <button onClick={closeFutureFlash} className="px-8 py-3 bg-white/10 hover:bg-white/20 rounded-full text-white text-sm uppercase tracking-widest transition-all">
                        Continue
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Footer */}
        <footer className="fixed bottom-4 w-full text-center z-0 pointer-events-none opacity-50">
          <p className="text-[10px] text-white/10 uppercase tracking-[0.3em]">
            The Invisible Thread
          </p>
        </footer>
      </main>
    </div>
  );
}
