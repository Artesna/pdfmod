import React, { useState, useEffect } from 'react';
import { Sparkles, X, Copy, Check, FileText, Edit3, ArrowRight, Wand2, Briefcase, Zap, AlignLeft, Coffee } from 'lucide-react';
import { summarizePDFContent, refineText, refineTextOption } from '../services/geminiService';
import { AppStatus, EditorData, SidebarMode } from '../types';

interface AISidebarProps {
  fullText: string;
  status: AppStatus;
  setStatus: (s: AppStatus) => void;
  isOpen: boolean;
  setIsOpen: (o: boolean) => void;
  mode: SidebarMode;
  setMode: (m: SidebarMode) => void;
  editorData: EditorData | null;
  onApplyEditor: (text: string, page: number, x: number, y: number, width?: number, height?: number) => void;
}

export const AISidebar: React.FC<AISidebarProps> = ({ 
  fullText, 
  status, 
  setStatus, 
  isOpen, 
  setIsOpen,
  mode,
  setMode,
  editorData,
  onApplyEditor
}) => {
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
  // Editor State
  const [editText, setEditText] = useState("");
  const [editInstruction, setEditInstruction] = useState("");

  useEffect(() => {
    if (editorData) {
        setEditText(editorData.originalText);
    }
  }, [editorData]);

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

  const handleRefine = async () => {
    if (!editText) return;
    setStatus(AppStatus.PROCESSING_AI);
    try {
        const result = await refineText(editText, editInstruction);
        setEditText(result);
    } catch (e) {
        console.error(e);
    } finally {
        setStatus(AppStatus.READY);
    }
  };

  const handleQuickRefine = async (option: 'grammar' | 'professional' | 'concise' | 'expand' | 'casual') => {
      if (!editText) return;
      setStatus(AppStatus.PROCESSING_AI);
      try {
          const result = await refineTextOption(editText, option);
          setEditText(result);
      } catch (e) {
          console.error(e);
      } finally {
          setStatus(AppStatus.READY);
      }
  };

  const handleApply = () => {
    if (!editorData) return;
    // We estimate a width based on length for the initial box, user can resize later
    const estimatedWidth = Math.min(Math.max(editText.length * 7, 200), 400); 
    onApplyEditor(editText, editorData.page, editorData.x, editorData.y, estimatedWidth, 50);
    setEditText("");
    setEditInstruction("");
    setMode('summary'); 
    setIsOpen(false);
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
      {/* Header with Tabs */}
      <div className="flex flex-col border-b border-gray-100 bg-white">
        <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-indigo-700">
            <Sparkles size={18} />
            <h2 className="font-semibold text-sm">AI Assistant</h2>
            </div>
            <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={16} />
            </button>
        </div>
        
        <div className="flex px-4 gap-4">
            <button 
                onClick={() => setMode('summary')}
                className={`pb-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${mode === 'summary' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
                <FileText size={12} />
                Summary
            </button>
            <button 
                onClick={() => setMode('editor')}
                className={`pb-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${mode === 'editor' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
                <Edit3 size={12} />
                Smart Editor
            </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {mode === 'summary' ? (
            <div className="space-y-4">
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
        ) : (
            <div className="space-y-4">
                {!editorData ? (
                    <div className="flex flex-col items-center justify-center h-40 text-center text-gray-400 p-4 border-2 border-dashed border-gray-100 rounded-xl">
                        <Edit3 size={24} className="mb-2 opacity-50" />
                        <p className="text-sm">Select text in the PDF and click "Smart Edit" to start editing.</p>
                    </div>
                ) : (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="bg-amber-50 p-3 rounded-lg border border-amber-100 text-xs text-amber-700">
                            Editing text from page {editorData.page}. This will create an overlay to replace original text.
                        </div>

                        <div className="space-y-2">
                             <div className="flex justify-between items-center">
                                <label className="text-xs font-semibold text-gray-700">Refined Content</label>
                            </div>
                            <textarea
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                className="w-full h-40 text-sm p-3 rounded-xl border border-gray-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all resize-none bg-gray-50"
                            />
                        </div>

                        {/* Quick Actions */}
                        <div className="space-y-2">
                            <label className="text-xs font-semibold text-gray-700">Quick Actions</label>
                            <div className="grid grid-cols-2 gap-2">
                                <button onClick={() => handleQuickRefine('grammar')} disabled={status === AppStatus.PROCESSING_AI} className="flex items-center gap-1.5 p-2 rounded-lg bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-xs text-gray-600 hover:text-indigo-600 transition-all">
                                    <Wand2 size={12} /> Grammar
                                </button>
                                <button onClick={() => handleQuickRefine('professional')} disabled={status === AppStatus.PROCESSING_AI} className="flex items-center gap-1.5 p-2 rounded-lg bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-xs text-gray-600 hover:text-indigo-600 transition-all">
                                    <Briefcase size={12} /> Formal
                                </button>
                                <button onClick={() => handleQuickRefine('concise')} disabled={status === AppStatus.PROCESSING_AI} className="flex items-center gap-1.5 p-2 rounded-lg bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-xs text-gray-600 hover:text-indigo-600 transition-all">
                                    <Zap size={12} /> Shorten
                                </button>
                                <button onClick={() => handleQuickRefine('expand')} disabled={status === AppStatus.PROCESSING_AI} className="flex items-center gap-1.5 p-2 rounded-lg bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-xs text-gray-600 hover:text-indigo-600 transition-all">
                                    <AlignLeft size={12} /> Expand
                                </button>
                                <button onClick={() => handleQuickRefine('casual')} disabled={status === AppStatus.PROCESSING_AI} className="flex items-center gap-1.5 p-2 rounded-lg bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-xs text-gray-600 hover:text-indigo-600 transition-all">
                                    <Coffee size={12} /> Casual
                                </button>
                            </div>
                        </div>

                         <div className="space-y-2 pt-2 border-t border-gray-100">
                            <label className="text-xs font-semibold text-gray-700">Custom Instruction</label>
                            <div className="flex gap-2">
                                <input 
                                    type="text"
                                    value={editInstruction}
                                    onChange={(e) => setEditInstruction(e.target.value)}
                                    placeholder="e.g. Translate to Spanish..."
                                    className="flex-1 text-xs p-2 rounded-lg border border-gray-200 focus:border-indigo-500 outline-none"
                                />
                                <button 
                                    onClick={handleRefine}
                                    disabled={!editInstruction || status === AppStatus.PROCESSING_AI}
                                    className="p-2 bg-gray-100 rounded-lg text-gray-600 hover:bg-indigo-100 hover:text-indigo-600 disabled:opacity-50"
                                >
                                    <ArrowRight size={14} />
                                </button>
                            </div>
                        </div>

                        <button
                            onClick={handleApply}
                            className="w-full mt-2 bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 px-4 py-2.5 rounded-lg text-sm font-medium transition-all shadow-sm hover:shadow flex items-center justify-center gap-2"
                        >
                            <Check size={16} />
                            Apply Changes
                        </button>
                    </div>
                )}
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