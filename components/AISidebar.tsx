import React, { useState } from 'react';
import { Sparkles, X, Copy, Check } from 'lucide-react';
import { summarizePDFContent } from '../services/geminiService';
import { AppStatus } from '../types';

interface AISidebarProps {
  fullText: string;
  status: AppStatus;
  setStatus: (s: AppStatus) => void;
}

export const AISidebar: React.FC<AISidebarProps> = ({ fullText, status, setStatus }) => {
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isOpen, setIsOpen] = useState(true);

  const handleSummarize = async () => {
    if (!fullText) return;
    setStatus(AppStatus.PROCESSING_AI);
    try {
      const result = await summarizePDFContent(fullText);
      setSummary(result);
    } catch (e) {
      setSummary("Error generating summary.");
    } finally {
      setStatus(AppStatus.READY);
    }
  };

  const handleCopy = () => {
    if (summary) {
      navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) {
    return (
      <button 
        onClick={() => setIsOpen(true)}
        className="fixed right-6 bottom-6 h-12 w-12 bg-indigo-600 rounded-full shadow-lg flex items-center justify-center text-white hover:bg-indigo-700 transition-transform hover:scale-105 z-30"
      >
        <Sparkles size={20} />
      </button>
    );
  }

  return (
    <div className="w-80 bg-white border-l border-gray-200 h-full flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.02)] z-10 relative">
      <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2 text-indigo-700">
          <Sparkles size={18} />
          <h2 className="font-semibold text-sm">AI Assistant</h2>
        </div>
        <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!fullText ? (
          <div className="flex flex-col items-center justify-center h-40 text-center text-gray-400 p-4 border-2 border-dashed border-gray-100 rounded-xl">
            <p className="text-sm">Upload a PDF to unlock AI features</p>
          </div>
        ) : !summary ? (
          <div className="space-y-4">
            <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100">
              <h3 className="text-indigo-900 font-medium text-sm mb-1">Document Summary</h3>
              <p className="text-indigo-700/80 text-xs leading-relaxed">
                Let Gemini analyze your document and provide a concise summary of the key points.
              </p>
            </div>
            <button
              onClick={handleSummarize}
              disabled={status === AppStatus.PROCESSING_AI}
              className="w-full bg-white border border-gray-200 text-gray-700 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50 px-4 py-3 rounded-xl text-sm font-medium transition-all shadow-sm flex items-center justify-center gap-2 group"
            >
              {status === AppStatus.PROCESSING_AI ? (
                 <div className="animate-spin h-4 w-4 border-2 border-indigo-600 border-t-transparent rounded-full" />
              ) : (
                <Sparkles size={16} className="text-gray-400 group-hover:text-indigo-500" />
              )}
              Generate Summary
            </button>
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center justify-between">
              <h3 className="text-gray-900 font-semibold text-sm">Summary</h3>
              <button 
                onClick={handleCopy}
                className="text-xs text-gray-500 hover:text-indigo-600 flex items-center gap-1 transition-colors"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="prose prose-sm max-w-none text-gray-600 text-sm leading-relaxed whitespace-pre-line bg-gray-50 p-4 rounded-xl border border-gray-100">
              {summary}
            </div>
            <button 
              onClick={() => setSummary(null)}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium w-full text-center py-2"
            >
              Start Over
            </button>
          </div>
        )}
      </div>
      
      <div className="p-4 border-t border-gray-100 bg-gray-50">
        <p className="text-[10px] text-center text-gray-400">
          Powered by Gemini 2.5 Flash
        </p>
      </div>
    </div>
  );
};
