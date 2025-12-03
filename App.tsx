
import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { Toolbar } from './components/Toolbar';
import { AISidebar } from './components/AISidebar';
import { AppStatus, Annotation, FontFamily, Tool, SelectionPopup, SidebarMode, EditorData, AlignmentGuide } from './types';
import { getPDFDocument, renderPageToCanvas, extractTextFromPDF, saveEditedPDF, renderTextLayer } from './services/pdfService';
import { improveText, changeTone, summarizeSelection } from './services/geminiService';
import { Plus, Trash2, Wand2, Minus, MessageSquareQuote, UploadCloud, StickyNote, Sparkles, Edit3, GripHorizontal, Move } from 'lucide-react';

const COLORS = ['#000000', '#EF4444', '#22C55E', '#3B82F6', '#F59E0B', '#6366F1'];
const FONT_SIZES = [10, 12, 14, 16, 18, 24, 32];
const FONTS: { label: string; value: FontFamily }[] = [
  { label: 'Sans', value: 'Helvetica' },
  { label: 'Serif', value: 'Times-Roman' },
  { label: 'Mono', value: 'Courier' },
];

const SNAP_THRESHOLD_PX = 5; // Snap threshold in screen pixels

const App: React.FC = () => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [scale, setScale] = useState(1.0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawPdfBytes, setRawPdfBytes] = useState<ArrayBuffer | null>(null);
  const [fullText, setFullText] = useState("");
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const [toneMenuOpen, setToneMenuOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [activeTool, setActiveTool] = useState<Tool>('cursor');
  const [selectionPopup, setSelectionPopup] = useState<SelectionPopup | null>(null);
  
  // Interaction State
  const [resizingAnnotationId, setResizingAnnotationId] = useState<string | null>(null);
  const [movingAnnotationId, setMovingAnnotationId] = useState<string | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  
  const interactionStartPos = useRef<{x: number, y: number, width: number, height: number, annotationX: number, annotationY: number} | null>(null);

  // Sidebar State
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('summary');
  const [editorData, setEditorData] = useState<EditorData | null>(null);

  // History for Undo/Redo
  const [history, setHistory] = useState<Annotation[][]>([]);
  const [redoStack, setRedoStack] = useState<Annotation[][]>([]);
  const editStartSnapshotRef = useRef<Annotation[] | null>(null);
  
  // Ref for annotation input selection
  const activeAnnotationSelectionRef = useRef<{ start: number, end: number } | null>(null);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load page when current page or pdfDoc changes
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    let isRendered = false;

    const render = async () => {
      try {
        await renderPageToCanvas(pdfDoc, currentPage, canvasRef.current!, scale);
        
        // Render Text Layer if ref exists
        if (textLayerRef.current) {
          await renderTextLayer(pdfDoc, currentPage, textLayerRef.current, scale);
        }
        
        isRendered = true;
      } catch (error) {
        console.error("Render error:", error);
      }
    };

    render();

    return () => { isRendered = false; };
  }, [pdfDoc, currentPage, scale]);

  // Handle Text Selection Logic
  useEffect(() => {
    const handleSelectionChange = () => {
      if (activeTool !== 'text-select') return;
      
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !containerRef.current) {
        if (!selection?.toString()) {
           setSelectionPopup(null);
        }
        return;
      }

      // Concatenate text from potentially multiple nodes (common in PDF.js numbers)
      const text = selection.toString().trim().replace(/\s+/g, ' ');
      
      if (text.length > 0) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        const containerRect = containerRef.current.getBoundingClientRect();

        // Check if selection is inside our container
        if (
             rect.top >= containerRect.top && 
             rect.bottom <= containerRect.bottom &&
             rect.left >= containerRect.left &&
             rect.right <= containerRect.right
        ) {
             const x = rect.left - containerRect.left + (rect.width / 2);
             const y = rect.top - containerRect.top;
             
             // Calculate PDF coordinates for potential annotation
             const pdfX = (rect.left - containerRect.left) / scale;
             const pdfY = (rect.top - containerRect.top) / scale;
             const pdfWidth = rect.width / scale;
             const pdfHeight = rect.height / scale;

             setSelectionPopup({
                 x,
                 y,
                 text,
                 pdfX,
                 pdfY,
                 width: pdfWidth,
                 height: pdfHeight
             });
        }
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mouseup', handleSelectionChange);
    
    return () => {
        document.removeEventListener('selectionchange', handleSelectionChange);
        document.removeEventListener('mouseup', handleSelectionChange);
    };
  }, [activeTool, scale]);

  // Handle Move and Resize Events with Snapping
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
        if (!interactionStartPos.current) return;
        
        const isResizing = !!resizingAnnotationId;
        const isMoving = !!movingAnnotationId;
        const activeId = resizingAnnotationId || movingAnnotationId;

        if (!activeId) return;

        const deltaX = (e.clientX - interactionStartPos.current.x) / scale;
        const deltaY = (e.clientY - interactionStartPos.current.y) / scale;

        const start = interactionStartPos.current;
        let newX = start.annotationX;
        let newY = start.annotationY;
        let newWidth = start.width;
        let newHeight = start.height;

        if (isMoving) {
            newX = start.annotationX + deltaX;
            newY = start.annotationY + deltaY;
        } else if (isResizing) {
            newWidth = Math.max(50, start.width + deltaX);
            newHeight = Math.max(14, start.height + deltaY); // Allow slightly smaller height
        }

        // Snapping Logic
        const newGuides: AlignmentGuide[] = [];
        const threshold = SNAP_THRESHOLD_PX / scale;
        
        // Collect snap targets (page edges and other annotations)
        const snapTargetsX: number[] = [0, canvasRef.current?.width ? canvasRef.current.width / scale : 0];
        const snapTargetsY: number[] = [0, canvasRef.current?.height ? canvasRef.current.height / scale : 0];
        
        annotations.forEach(ann => {
            if (ann.id === activeId || ann.page !== currentPage) return;
            snapTargetsX.push(ann.x, ann.x + ann.width, ann.x + ann.width / 2);
            snapTargetsY.push(ann.y, ann.y + ann.height, ann.y + ann.height / 2);
        });

        // Current edges of the active annotation
        const edgesX = isMoving 
            ? [newX, newX + newWidth, newX + newWidth / 2] 
            : [newX + newWidth]; // Only snap right edge when resizing
        
        const edgesY = isMoving
            ? [newY, newY + newHeight, newY + newHeight / 2]
            : [newY + newHeight]; // Only snap bottom edge when resizing

        // Snap X
        let snappedXDiff = 0;
        let minDistX = threshold;
        
        // Find best snap for X
        if (isMoving) {
            // Check left edge
            for (const target of snapTargetsX) {
                if (Math.abs(target - newX) < minDistX) {
                    minDistX = Math.abs(target - newX);
                    snappedXDiff = target - newX;
                    newGuides.push({ type: 'vertical', position: target });
                }
            }
            // Check right edge
            if (Math.abs(snappedXDiff) < Number.EPSILON) {
                for (const target of snapTargetsX) {
                    if (Math.abs(target - (newX + newWidth)) < minDistX) {
                         minDistX = Math.abs(target - (newX + newWidth));
                         snappedXDiff = target - (newX + newWidth);
                         newGuides.push({ type: 'vertical', position: target });
                    }
                }
            }
            // Check center
             if (Math.abs(snappedXDiff) < Number.EPSILON) {
                for (const target of snapTargetsX) {
                    if (Math.abs(target - (newX + newWidth/2)) < minDistX) {
                         minDistX = Math.abs(target - (newX + newWidth/2));
                         snappedXDiff = target - (newX + newWidth/2);
                         newGuides.push({ type: 'vertical', position: target });
                    }
                }
            }
             newX += snappedXDiff;
        } else if (isResizing) {
            // Snap width (right edge)
             for (const target of snapTargetsX) {
                if (Math.abs(target - (newX + newWidth)) < minDistX) {
                    minDistX = Math.abs(target - (newX + newWidth));
                    snappedXDiff = target - (newX + newWidth); // Adjustment needed for right edge
                    newGuides.push({ type: 'vertical', position: target });
                }
            }
            newWidth += snappedXDiff;
        }

         // Snap Y
         let snappedYDiff = 0;
         let minDistY = threshold;

         if (isMoving) {
             // Top
             for (const target of snapTargetsY) {
                 if (Math.abs(target - newY) < minDistY) {
                     minDistY = Math.abs(target - newY);
                     snappedYDiff = target - newY;
                     newGuides.push({ type: 'horizontal', position: target });
                 }
             }
             // Bottom
             if (Math.abs(snappedYDiff) < Number.EPSILON) {
                 for (const target of snapTargetsY) {
                     if (Math.abs(target - (newY + newHeight)) < minDistY) {
                         minDistY = Math.abs(target - (newY + newHeight));
                         snappedYDiff = target - (newY + newHeight);
                         newGuides.push({ type: 'horizontal', position: target });
                     }
                 }
             }
              // Center
             if (Math.abs(snappedYDiff) < Number.EPSILON) {
                 for (const target of snapTargetsY) {
                     if (Math.abs(target - (newY + newHeight/2)) < minDistY) {
                         minDistY = Math.abs(target - (newY + newHeight/2));
                         snappedYDiff = target - (newY + newHeight/2);
                         newGuides.push({ type: 'horizontal', position: target });
                     }
                 }
             }
             newY += snappedYDiff;
         } else if (isResizing) {
             // Snap height (bottom edge)
             for (const target of snapTargetsY) {
                 if (Math.abs(target - (newY + newHeight)) < minDistY) {
                     minDistY = Math.abs(target - (newY + newHeight));
                     snappedYDiff = target - (newY + newHeight);
                     newGuides.push({ type: 'horizontal', position: target });
                 }
             }
             newHeight += snappedYDiff;
         }

        setAlignmentGuides(newGuides);

        setAnnotations(prev => prev.map(ann => 
            ann.id === activeId 
            ? { ...ann, x: newX, y: newY, width: newWidth, height: newHeight }
            : ann
        ));
    };

    const handleMouseUp = () => {
        if (resizingAnnotationId || movingAnnotationId) {
            setResizingAnnotationId(null);
            setMovingAnnotationId(null);
            interactionStartPos.current = null;
            setAlignmentGuides([]);
        }
    };

    if (resizingAnnotationId || movingAnnotationId) {
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingAnnotationId, movingAnnotationId, scale, annotations, currentPage]);

  // Click outside handler to deselect annotations
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.annotation-wrapper') && !(e.target as HTMLElement).closest('.annotation-toolbar')) {
        setActiveAnnotationId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [history, redoStack, annotations]);

  // Close tone menu when active annotation changes
  useEffect(() => {
    setToneMenuOpen(false);
  }, [activeAnnotationId]);

  const addToHistory = () => {
    setHistory(prev => [...prev, annotations]);
    setRedoStack([]);
  };

  const undo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    const newHistory = history.slice(0, history.length - 1);
    setRedoStack(prev => [...prev, annotations]);
    setAnnotations(previous);
    setHistory(newHistory);
    setActiveAnnotationId(null);
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const newRedoStack = redoStack.slice(0, redoStack.length - 1);
    setHistory(prev => [...prev, annotations]);
    setAnnotations(next);
    setRedoStack(newRedoStack);
    setActiveAnnotationId(null);
  };

  const processFile = async (file: File) => {
    setStatus(AppStatus.LOADING_PDF);
    setFileName(file.name);
    setAnnotations([]);
    setHistory([]);
    setRedoStack([]);
    setActiveAnnotationId(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const bufferForPdfJs = arrayBuffer.slice(0); 
      setRawPdfBytes(arrayBuffer);
      
      const loadedPdf = await getPDFDocument(bufferForPdfJs);
      setPdfDoc(loadedPdf);
      setTotalPages(loadedPdf.numPages);
      setCurrentPage(1);
      
      const text = await extractTextFromPDF(loadedPdf);
      setFullText(text);
      
      setStatus(AppStatus.READY);
    } catch (error) {
      console.error("Load failed", error);
      setStatus(AppStatus.ERROR);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type === 'application/pdf') {
        processFile(file);
    }
  };

  const createAnnotationFromSelection = () => {
    if (!selectionPopup) return;

    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      page: currentPage,
      x: selectionPopup.pdfX,
      y: selectionPopup.pdfY,
      text: selectionPopup.text,
      width: 200,
      height: 30,
      isEditing: true,
      color: '#000000',
      fontSize: 12,
      fontFamily: 'Helvetica'
    };

    addToHistory();
    setAnnotations([...annotations, newAnnotation]);
    setActiveAnnotationId(newAnnotation.id);
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
    setActiveTool('cursor'); 
  };

  const createSummaryAnnotationFromSelection = async () => {
    if (!selectionPopup) return;
    addToHistory();
    setStatus(AppStatus.PROCESSING_AI);
    try {
      const summary = await summarizeSelection(selectionPopup.text);
      const newAnnotation: Annotation = {
        id: Date.now().toString(),
        page: currentPage,
        x: selectionPopup.pdfX,
        y: selectionPopup.pdfY,
        text: summary,
        width: 300,
        height: 60,
        isEditing: true,
        color: '#000000',
        fontSize: 12,
        fontFamily: 'Helvetica'
      };
      setAnnotations(prev => [...prev, newAnnotation]);
      setActiveAnnotationId(newAnnotation.id);
      setSelectionPopup(null);
      window.getSelection()?.removeAllRanges();
      setActiveTool('cursor');
    } catch (e) {
      console.error(e);
    } finally {
      setStatus(AppStatus.READY);
    }
  };

  // Immediate "Smart Edit" - creates an overlay annotation right over the text
  const instantSmartEdit = () => {
    if (!selectionPopup) return;
    
    // Heuristic: Estimate font size based on selection height.
    // Text usually occupies 60-80% of line height.
    const estimatedFontSize = Math.round(selectionPopup.height * 0.75);
    // Clamp font size to reasonable bounds
    const safeFontSize = Math.max(8, Math.min(estimatedFontSize, 72));

    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      page: currentPage,
      x: selectionPopup.pdfX,
      y: selectionPopup.pdfY,
      text: selectionPopup.text, // Pre-fill with selected text
      width: selectionPopup.width,
      height: selectionPopup.height,
      isEditing: true,
      color: '#000000',
      fontSize: safeFontSize, 
      fontFamily: 'Helvetica',
      isOverlay: true // Crucial: White background to "erase" old text
    };

    addToHistory();
    setAnnotations(prev => [...prev, newAnnotation]);
    setActiveAnnotationId(newAnnotation.id);
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
    setActiveTool('cursor');
    
    // Also prep sidebar data in case they want to use AI on this new box later
    setEditorData({
        originalText: selectionPopup.text,
        page: currentPage,
        x: selectionPopup.pdfX,
        y: selectionPopup.pdfY
    });
  };

  const handleApplyEditor = (text: string, page: number, x: number, y: number, width?: number, height?: number) => {
    const newAnnotation: Annotation = {
        id: Date.now().toString(),
        page: page,
        x: x,
        y: y,
        text: text,
        width: width || 300,
        height: height || 30,
        isEditing: false,
        color: '#000000',
        fontSize: 12,
        fontFamily: 'Helvetica',
        isOverlay: true // White background enabled
    };
    addToHistory();
    setAnnotations(prev => [...prev, newAnnotation]);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pdfDoc) return;
    if (activeTool === 'text-select') return;
    if ((e.target as HTMLElement).closest('.annotation-wrapper')) return;
    
    const rect = containerRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const pdfX = x / scale;
    const pdfY = y / scale;

    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      page: currentPage,
      x: pdfX,
      y: pdfY,
      text: "Type here...",
      width: 150,
      height: 40,
      isEditing: true,
      color: '#000000',
      fontSize: 12,
      fontFamily: 'Helvetica'
    };

    addToHistory();
    setAnnotations([...annotations, newAnnotation]);
    setActiveAnnotationId(newAnnotation.id);
  };

  const updateAnnotation = (id: string, updates: Partial<Annotation>) => {
    setAnnotations(annotations.map(ann => ann.id === id ? { ...ann, ...updates } : ann));
  };

  const deleteAnnotation = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    addToHistory();
    setAnnotations(annotations.filter(ann => ann.id !== id));
    if (activeAnnotationId === id) setActiveAnnotationId(null);
  };

  const handleResizeStart = (e: React.MouseEvent, id: string, width: number, height: number, annX: number, annY: number) => {
    e.stopPropagation();
    e.preventDefault(); 
    addToHistory();
    setResizingAnnotationId(id);
    interactionStartPos.current = { x: e.clientX, y: e.clientY, width, height, annotationX: annX, annotationY: annY };
  };

  const handleMoveStart = (e: React.MouseEvent, id: string, annX: number, annY: number, width: number, height: number) => {
    e.stopPropagation();
    e.preventDefault();
    addToHistory();
    setMovingAnnotationId(id);
    interactionStartPos.current = { x: e.clientX, y: e.clientY, width, height, annotationX: annX, annotationY: annY };
  };

  const improveAnnotation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const ann = annotations.find(a => a.id === id);
    if (!ann || !ann.text) return;

    addToHistory();
    setStatus(AppStatus.PROCESSING_AI);
    
    let textToProcess = ann.text;
    let isPartial = false;
    let start = 0, end = 0;

    if (activeAnnotationSelectionRef.current && activeAnnotationSelectionRef.current.end > activeAnnotationSelectionRef.current.start) {
        start = activeAnnotationSelectionRef.current.start;
        end = activeAnnotationSelectionRef.current.end;
        textToProcess = ann.text.substring(start, end);
        isPartial = true;
    }

    try {
      const improved = await improveText(textToProcess);
      let newText = ann.text;
      if (isPartial) {
        newText = ann.text.substring(0, start) + improved.trim() + ann.text.substring(end);
      } else {
        newText = improved.trim();
      }
      updateAnnotation(id, { text: newText });
    } finally {
      setStatus(AppStatus.READY);
      activeAnnotationSelectionRef.current = null;
    }
  };

  const handleToneChange = async (e: React.MouseEvent, id: string, tone: 'professional' | 'casual') => {
    e.stopPropagation();
    setToneMenuOpen(false);
    const ann = annotations.find(a => a.id === id);
    if (!ann || !ann.text) return;

    addToHistory();
    setStatus(AppStatus.PROCESSING_AI);

    let textToProcess = ann.text;
    let isPartial = false;
    let start = 0, end = 0;

    if (activeAnnotationSelectionRef.current && activeAnnotationSelectionRef.current.end > activeAnnotationSelectionRef.current.start) {
        start = activeAnnotationSelectionRef.current.start;
        end = activeAnnotationSelectionRef.current.end;
        textToProcess = ann.text.substring(start, end);
        isPartial = true;
    }

    try {
      const rewritten = await changeTone(textToProcess, tone);
      let newText = ann.text;
      if (isPartial) {
        newText = ann.text.substring(0, start) + rewritten.trim() + ann.text.substring(end);
      } else {
        newText = rewritten.trim();
      }
      updateAnnotation(id, { text: newText });
    } finally {
      setStatus(AppStatus.READY);
      activeAnnotationSelectionRef.current = null;
    }
  };

  const handleDownload = async () => {
    if (!rawPdfBytes) return;
    setStatus(AppStatus.SAVING);
    try {
      const editedBytes = await saveEditedPDF(rawPdfBytes, annotations);
      const blob = new Blob([editedBytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `edited_${fileName}`;
      link.click();
    } catch (e) {
      console.error(e);
      alert("Failed to save PDF");
    } finally {
      setStatus(AppStatus.READY);
    }
  };

  const getFontFamilyStyle = (font: FontFamily) => {
    switch (font) {
      case 'Courier': return 'font-mono';
      case 'Times-Roman': return 'font-serif';
      default: return 'font-sans';
    }
  };

  const handleInputSelect = (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const target = e.target as HTMLInputElement;
    activeAnnotationSelectionRef.current = {
        start: target.selectionStart || 0,
        end: target.selectionEnd || 0
    };
  };

  return (
    <div 
        className="flex flex-col h-screen overflow-hidden bg-gray-50 text-gray-900 font-sans"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
    >
      <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="application/pdf" className="hidden" />
      
      {isDraggingFile && (
        <div className="absolute inset-0 z-50 bg-indigo-600/10 backdrop-blur-sm border-4 border-indigo-600 border-dashed m-4 rounded-2xl flex items-center justify-center pointer-events-none">
            <div className="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center animate-bounce-short">
                <UploadCloud size={64} className="text-indigo-600 mb-4" />
                <h3 className="text-2xl font-bold text-gray-800">Drop PDF here</h3>
            </div>
        </div>
      )}

      <Toolbar 
        scale={scale}
        onZoomIn={() => setScale(s => Math.min(s + 0.25, 3))}
        onZoomOut={() => setScale(s => Math.max(s - 0.25, 0.5))}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        onDownload={handleDownload}
        onUploadClick={() => fileInputRef.current?.click()}
        fileName={fileName}
        isSaving={status === AppStatus.SAVING}
        onUndo={undo}
        onRedo={redo}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
        activeTool={activeTool}
        onToolChange={setActiveTool}
      />

      <div className="flex flex-1 overflow-hidden relative">
        <div className="flex-1 overflow-auto bg-gray-100 flex justify-center p-8 relative scroll-smooth" id="scroll-container">
          {status === AppStatus.LOADING_PDF && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/50 backdrop-blur-sm z-50">
              <div className="flex flex-col items-center gap-4 bg-white p-6 rounded-2xl shadow-xl border border-gray-100">
                <div className="animate-spin h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full" />
                <p className="text-base font-semibold text-gray-700">Loading Document...</p>
              </div>
            </div>
          )}

          {!pdfDoc && status !== AppStatus.LOADING_PDF && (
             <div className="flex flex-col items-center justify-center h-full max-w-md text-center p-6 animate-in fade-in zoom-in-95 duration-300">
                <div onClick={() => fileInputRef.current?.click()} className="group w-full aspect-[4/3] bg-white border-2 border-dashed border-gray-300 rounded-3xl flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-indigo-500 hover:bg-indigo-50/50 transition-all duration-300 mb-8 shadow-sm hover:shadow-md">
                  <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                    <Plus size={32} />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-gray-900">Upload PDF</h2>
                    <p className="text-sm text-gray-500">Drag & drop or click to browse</p>
                  </div>
                </div>
             </div>
          )}

          {pdfDoc && (
            <div 
              ref={containerRef}
              className="relative transition-all duration-200 ease-out origin-top my-auto"
              onClick={handleCanvasClick}
              style={{ 
                width: canvasRef.current?.width ? canvasRef.current.width / window.devicePixelRatio : 'auto', 
                height: canvasRef.current?.height ? canvasRef.current.height / window.devicePixelRatio : 'auto',
                cursor: activeTool === 'cursor' ? 'text' : 'default'
              }}
            >
              <canvas ref={canvasRef} className="block pointer-events-none bg-white shadow-2xl shadow-gray-900/10 rounded-sm" />
              
              <div ref={textLayerRef} className={`textLayer ${activeTool === 'text-select' ? 'active' : ''}`}/>
              
              {/* Alignment Guides */}
              {alignmentGuides.map((guide, i) => (
                <div
                    key={i}
                    className="absolute bg-cyan-500 z-[100] pointer-events-none"
                    style={{
                        left: guide.type === 'vertical' ? guide.position * scale : 0,
                        top: guide.type === 'horizontal' ? guide.position * scale : 0,
                        width: guide.type === 'vertical' ? '1px' : '100%',
                        height: guide.type === 'horizontal' ? '1px' : '100%',
                        borderLeft: guide.type === 'vertical' ? '1px dashed #06b6d4' : 'none',
                        borderTop: guide.type === 'horizontal' ? '1px dashed #06b6d4' : 'none',
                        backgroundColor: 'transparent'
                    }}
                />
              ))}

              {selectionPopup && (
                  <div 
                    className="absolute z-[60] flex items-center gap-1 p-1.5 bg-gray-900 text-white rounded-lg shadow-2xl animate-in fade-in zoom-in-95 duration-200"
                    style={{ 
                      left: selectionPopup.x, 
                      top: selectionPopup.y - 12, 
                      transform: 'translate(-50%, -100%)' 
                    }}
                  >
                      <button 
                        onClick={(e) => { e.stopPropagation(); createAnnotationFromSelection(); }} 
                        className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/20 rounded-md transition-colors text-xs font-medium whitespace-nowrap"
                      >
                        <StickyNote size={14} /> Note
                      </button>
                      
                      <div className="w-px h-4 bg-white/20 mx-0.5" />
                      
                      <button 
                        onClick={(e) => { e.stopPropagation(); createSummaryAnnotationFromSelection(); }} 
                        className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/20 rounded-md transition-colors text-xs font-medium whitespace-nowrap"
                        disabled={status === AppStatus.PROCESSING_AI}
                      >
                         {status === AppStatus.PROCESSING_AI ? <div className="animate-spin h-3 w-3 border-2 border-white/50 border-t-white rounded-full" /> : <Sparkles size={14} />} 
                         Summarize
                      </button>

                      <div className="w-px h-4 bg-white/20 mx-0.5" />

                      <button 
                        onClick={(e) => { e.stopPropagation(); instantSmartEdit(); }} 
                        className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/20 rounded-md transition-colors text-xs font-medium whitespace-nowrap"
                      >
                        <Edit3 size={14} /> Smart Edit
                      </button>

                      <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-900" />
                  </div>
              )}

              {annotations.filter(a => a.page === currentPage).map(ann => {
                const isActive = activeAnnotationId === ann.id;
                
                return (
                  <div
                    key={ann.id}
                    className={`annotation-wrapper absolute group ${isActive ? 'z-50' : 'z-10 hover:z-40'}`}
                    onClick={(e) => { e.stopPropagation(); setActiveAnnotationId(ann.id); }}
                    style={{
                      left: ann.x * scale,
                      top: ann.y * scale,
                      width: ann.width ? ann.width * scale : 'auto',
                      height: ann.height ? ann.height * scale : 'auto',
                      backgroundColor: ann.isOverlay ? 'white' : 'transparent', 
                    }}
                  >
                    {/* Render static text preview only for non-overlays to avoid duplication visually */}
                    {!isActive && ann.text.trim().length > 0 && !ann.isOverlay && (
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-gray-800/90 backdrop-blur text-white text-[11px] font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap shadow-xl select-none max-w-[200px] truncate border border-white/10">
                        {ann.text}
                        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-gray-800/90 rotate-45 border-b border-r border-white/10"></div>
                      </div>
                    )}

                    <div className={`relative w-full h-full transition-all duration-200 ${isActive ? 'ring-2 ring-indigo-500/50 rounded-sm' : ''}`}>
                        
                        {/* Move Handle */}
                        {isActive && (
                            <div 
                                className="absolute -top-3 left-1/2 -translate-x-1/2 cursor-move p-1 bg-white rounded-full shadow-md border border-gray-200 text-indigo-500 hover:text-indigo-700 hover:scale-110 transition-all z-20"
                                onMouseDown={(e) => handleMoveStart(e, ann.id, ann.x, ann.y, ann.width, ann.height)}
                            >
                                <Move size={12} />
                            </div>
                        )}

                        <textarea
                            value={ann.text}
                            onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
                            onFocus={() => { editStartSnapshotRef.current = annotations; }}
                            onSelect={handleInputSelect}
                            onBlur={() => {
                              if (editStartSnapshotRef.current && JSON.stringify(editStartSnapshotRef.current) !== JSON.stringify(annotations)) {
                                  setHistory(prev => [...prev, editStartSnapshotRef.current!]);
                                  setRedoStack([]);
                              }
                              editStartSnapshotRef.current = null;
                            }}
                            // For overlays, we want full opacity and text-black to mimic replacement.
                            className={`w-full h-full border-none outline-none resize-none overflow-hidden ${getFontFamilyStyle(ann.fontFamily)} ${ann.isOverlay ? 'text-black bg-white' : 'bg-transparent'}`}
                            style={{ 
                                fontSize: `${ann.fontSize * scale}px`,
                                color: ann.color,
                                lineHeight: '1.2'
                            }}
                            autoFocus={isActive}
                            placeholder="Type..."
                        />
                        
                        {/* Resize Handle */}
                        {isActive && (
                            <div 
                                className="absolute bottom-0 right-0 cursor-se-resize p-1 hover:bg-indigo-100 rounded-tl-lg text-indigo-500 transition-colors"
                                onMouseDown={(e) => handleResizeStart(e, ann.id, ann.width, ann.height, ann.x, ann.y)}
                            >
                                <GripHorizontal size={14} className="rotate-[-45deg]" />
                            </div>
                        )}
                    </div>
                    
                    {isActive && (
                      <div className="annotation-toolbar absolute top-full mt-2 left-0 bg-white shadow-2xl shadow-indigo-900/10 rounded-xl border border-gray-100 p-2 flex items-center gap-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200 min-w-max">
                        <div className="flex items-center bg-gray-50 rounded-lg border border-gray-200/60 overflow-hidden">
                          <button onClick={(e) => { e.stopPropagation(); addToHistory(); const idx = FONT_SIZES.indexOf(ann.fontSize); if (idx > 0) updateAnnotation(ann.id, { fontSize: FONT_SIZES[idx - 1] }); }} className="p-1.5 hover:bg-gray-200/50 text-gray-600 transition-colors">
                            <Minus size={12} />
                          </button>
                          <span className="text-[10px] font-bold text-gray-700 w-6 text-center">{ann.fontSize}</span>
                          <button onClick={(e) => { e.stopPropagation(); addToHistory(); const idx = FONT_SIZES.indexOf(ann.fontSize); if (idx < FONT_SIZES.length - 1) updateAnnotation(ann.id, { fontSize: FONT_SIZES[idx + 1] }); }} className="p-1.5 hover:bg-gray-200/50 text-gray-600 transition-colors">
                            <Plus size={12} />
                          </button>
                        </div>
                        
                        <div className="w-px h-5 bg-gray-200 mx-0.5" />
                        
                        <div className="flex gap-1 bg-gray-50 rounded-lg p-1 border border-gray-200/60">
                          {FONTS.map(font => (
                            <button key={font.value} onClick={(e) => { e.stopPropagation(); addToHistory(); updateAnnotation(ann.id, { fontFamily: font.value }); }} className={`w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold transition-all ${ann.fontFamily === font.value ? 'bg-white shadow-sm text-indigo-600 ring-1 ring-black/5' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`} title={font.label}>
                              {font.label.charAt(0)}
                            </button>
                          ))}
                        </div>

                        <div className="w-px h-5 bg-gray-200 mx-0.5" />

                        <div className="flex items-center gap-1.5 px-1">
                          {COLORS.map(color => (
                            <button key={color} onClick={(e) => { e.stopPropagation(); addToHistory(); updateAnnotation(ann.id, { color }); }} className={`w-4 h-4 rounded-full border border-gray-200 transition-transform ${ann.color === color ? 'ring-2 ring-indigo-500 ring-offset-1 scale-110' : 'hover:scale-110'}`} style={{ backgroundColor: color }} title={color} />
                          ))}
                        </div>

                        <div className="w-px h-5 bg-gray-200 mx-0.5" />
                        
                        <div className="flex items-center gap-1">
                             <button onClick={(e) => improveAnnotation(e, ann.id)} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 transition-colors" title="Improve Text (AI)" onMouseDown={(e) => e.preventDefault()}>
                                <Wand2 size={14} />
                             </button>
                             <div className="relative">
                                <button onClick={(e) => { e.stopPropagation(); setToneMenuOpen(!toneMenuOpen); }} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 transition-colors" title="Change Tone (AI)" onMouseDown={(e) => e.preventDefault()}>
                                    <MessageSquareQuote size={14} />
                                </button>
                                {toneMenuOpen && (
                                    <div className="absolute top-full mt-2 left-0 bg-white rounded-lg shadow-xl border border-gray-100 py-1 w-32 z-[60] animate-in fade-in zoom-in-95 duration-150">
                                        <button onClick={(e) => handleToneChange(e, ann.id, 'professional')} className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 font-medium transition-colors">Professional</button>
                                        <button onClick={(e) => handleToneChange(e, ann.id, 'casual')} className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 font-medium transition-colors">Casual</button>
                                    </div>
                                )}
                             </div>
                        </div>

                         <div className="w-px h-5 bg-gray-200 mx-0.5" />
                        
                        <button onClick={(e) => deleteAnnotation(e, ann.id)} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 hover:text-red-600 transition-colors" title="Delete" onMouseDown={(e) => e.preventDefault()}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        
        <AISidebar 
            fullText={fullText} 
            status={status} 
            setStatus={setStatus} 
            isOpen={sidebarOpen}
            setIsOpen={setSidebarOpen}
            mode={sidebarMode}
            setMode={setSidebarMode}
            editorData={editorData}
            onApplyEditor={handleApplyEditor}
        />
      </div>
    </div>
  );
};

export default App;
