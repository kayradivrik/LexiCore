import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Plus,
  Search,
  Pin,
  Trash2,
  Download,
  Volume2,
  Eye,
  Edit3,
  Columns2,
  ArrowLeft,
  Check,
  Heading2,
  Bold,
  Italic,
  Highlighter,
  Code,
  List,
  CheckSquare,
  Table2,
  Quote,
  ImagePlus,
  Printer,
  Copy,
  FileText,
  Sparkles,
  X,
  BookmarkPlus,
  ZoomIn,
} from 'lucide-react';
import {
  addWordCard,
  createStudyNote,
  db,
  deleteStudyNote,
  updateStudyNote,
} from '../../db/db';
import type { NoteAttachment, NoteCategory, StudyNote } from '../../types';
import { compressImageFile } from '../../utils/avatars';
import { speakText, stopSpeaking } from '../../utils/speech';

interface NotesStudioProps {
  ttsRate: number;
  ttsVoiceName: string;
}

const CATEGORIES: Array<{ id: NoteCategory; label: string; color: string }> = [
  { id: 'grammar', label: 'Gramer', color: '#FF4D00' },
  { id: 'vocab', label: 'Kelime & Kalıp', color: '#3B82F6' },
  { id: 'speaking', label: 'Konuşma', color: '#10B981' },
  { id: 'exam', label: 'Sınav / IELTS', color: '#A855F7' },
  { id: 'listening', label: 'Dinleme & Okuma', color: '#06B6D4' },
  { id: 'general', label: 'Genel', color: '#71717A' },
];

const STARTER_TEMPLATES = [
  {
    title: 'İngilizce Zamanlar Karşılaştırma Tablosu',
    category: 'grammar' as NoteCategory,
    tags: ['tenses', 'gramer', 'temel'],
    content: `# Zamanlar (Tenses) Hızlı Özet

## Karşılaştırma Tablosu
| Zaman | Kullanım | Örnek Cümle |
| --- | --- | --- |
| **Present Simple** | Rutin & genel gerçekler | I \`study\` English every morning. |
| **Past Simple** | Zamanı belli bitmiş olay | I \`finished\` the report yesterday. |
| **Present Perfect** | Etkisi süren / deneyimler | I ==have completed== 30 cards today. |

## Altın Kural
> **since** başlangıç noktası için (\`since 2024\`), **for** toplam süre için (\`for two hours\`) kullanılır.

## Bugünkü Ders Hedeflerim
- [x] Present Perfect farkını anla
- [ ] Kendi 5 örnek cümlemi yaz
- [ ] Gölgeleme laboratuvarında sesli tekrar et`,
  },
  {
    title: 'IELTS / Akademik Yazma Şablonu',
    category: 'exam' as NoteCategory,
    tags: ['ielts', 'writing', 'essay'],
    content: `# Opinion Essay Yapısı

## 1. Giriş (Introduction)
- Konuyu kendi kelimelerinle yeniden ifade et (*Paraphrase*).
- Net duruşunu belirt: \`In my view, the benefits far outweigh the drawbacks.\`

## 2. Gelişme Bağlaçları
| Amaç | Akademik Bağlaçlar |
| --- | --- |
| Ek Bilgi | **Furthermore**, **Moreover**, **In addition** |
| Zıtlık | **However**, **Nevertheless**, **On the other hand** |
| Sonuç | **Consequently**, **Therefore**, **As a result** |

> Her paragrafta 1 ana fikir + 1 somut örnek ver!`,
  },
  {
    title: 'Günlük Diyalog & Phrasal Verbs Notu',
    category: 'speaking' as NoteCategory,
    tags: ['speaking', 'phrasal'],
    content: `## Doğal Konuşma İfadeleri
- **play it by ear** → ==duruma göre hareket etmek==
- **on the same page** → ==aynı fikirde / hemfikir olmak==
- **figure out** → ==çözmek, anlamak==

> "Let us grab a coffee and make sure we are **on the same page**."`,
  },
];

// =========================================================================
// SAFE XSS-FREE RICH MARKDOWN RENDERER (Tables, Checklists, Images, Highlights, Code)
// =========================================================================

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|==[^=]+==|`[^`]+`|\*[^*\s][^*]*\*)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
      return (
        <mark
          key={idx}
          className="rounded bg-[#FF4D00]/25 px-1 py-0.5 font-semibold text-orange-200"
        >
          {part.slice(2, -2)}
        </mark>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-[#27272A] bg-[#09090B] px-1.5 py-0.5 font-mono text-[12px] text-[#FF4D00]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-zinc-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface RichNotePreviewProps {
  content: string;
  attachments: NoteAttachment[];
  onToggleChecklistLine: (lineIndex: number) => void;
  onZoomImage: (att: NoteAttachment) => void;
}

const RichNotePreview: React.FC<RichNotePreviewProps> = ({
  content,
  attachments,
  onToggleChecklistLine,
  onZoomImage,
}) => {
  const attMap = useMemo(() => {
    const m = new Map<string, NoteAttachment>();
    for (const a of attachments) m.set(a.id, a);
    return m;
  }, [attachments]);

  if (!content.trim() && attachments.length === 0) {
    return (
      <p className="py-6 text-xs italic text-zinc-500">
        Önizlemek için ders notunuzu yazın veya Ctrl+V ile ekran görüntüsü yapıştırın...
      </p>
    );
  }

  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Blank line
    if (!trimmed) {
      blocks.push(<div key={`sp-${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    // Fenced code block ```
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded-xl border border-[#27272A] bg-[#09090B] p-3 font-mono text-xs leading-relaxed text-zinc-200"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Markdown Table block: header | ... followed by | --- |
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())
    ) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(trimmed);
      const bodyRows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(parseRow(lines[i]));
        i++;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="overflow-x-auto rounded-xl border border-[#27272A] bg-[#09090B]"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#27272A] bg-[#18181B]">
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 font-bold text-[#FF4D00]">
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272A]/60">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-[#18181B]/60">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-zinc-200">
                      {renderInlineFormatting(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Embedded Attachment Image: ![caption](att:id)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(att:([^)]+)\)$/);
    if (imgMatch) {
      const caption = imgMatch[1] || 'Ders görseli';
      const att = attMap.get(imgMatch[2]);
      if (att) {
        blocks.push(
          <figure
            key={`img-${i}`}
            className="group relative overflow-hidden rounded-2xl border border-[#27272A] bg-[#09090B]"
          >
            <button
              type="button"
              onClick={() => onZoomImage(att)}
              className="relative block w-full text-left"
            >
              <img
                src={att.dataUrl}
                alt={caption}
                className="max-h-80 w-full object-contain bg-black/40"
              />
              <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-1 text-[10px] font-semibold text-white opacity-90 transition group-hover:bg-[#FF4D00]">
                <ZoomIn className="h-3 w-3" />
                Büyüt
              </span>
            </button>
            {caption && (
              <figcaption className="border-t border-[#27272A]/80 px-3 py-1.5 font-mono text-[10px] text-zinc-400">
                {caption}
              </figcaption>
            )}
          </figure>
        );
      } else {
        blocks.push(
          <p key={`img-miss-${i}`} className="font-mono text-[11px] text-zinc-500">
            [Görsel kaldırıldı: {caption}]
          </p>
        );
      }
      i++;
      continue;
    }

    // Horizontal Rule
    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-2 border-[#27272A]" />);
      i++;
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h5 key={`h3-${i}`} className="pt-1.5 text-sm font-bold text-zinc-100">
          {renderInlineFormatting(trimmed.slice(4))}
        </h5>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h4
          key={`h2-${i}`}
          className="border-b border-[#27272A]/60 pb-1 pt-2 text-base font-extrabold text-[#FF4D00]"
        >
          {renderInlineFormatting(trimmed.slice(3))}
        </h4>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      blocks.push(
        <h3 key={`h1-${i}`} className="pt-2 text-lg font-extrabold text-white">
          {renderInlineFormatting(trimmed.slice(2))}
        </h3>
      );
      i++;
      continue;
    }

    // Interactive Checklist: - [ ] or - [x]
    const checkMatch = trimmed.match(/^-\s*\[([ xX])\]\s*(.*)$/);
    if (checkMatch) {
      const checked = checkMatch[1].toLowerCase() === 'x';
      const lineIdx = i;
      blocks.push(
        <button
          key={`chk-${i}`}
          type="button"
          onClick={() => onToggleChecklistLine(lineIdx)}
          className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left transition hover:bg-[#09090B]"
        >
          <span
            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] transition ${
              checked
                ? 'border-emerald-500 bg-emerald-500 text-[#09090B]'
                : 'border-zinc-600 bg-[#09090B]'
            }`}
          >
            {checked && <Check className="h-3 w-3 stroke-[3]" />}
          </span>
          <span
            className={`min-w-0 flex-1 break-words text-sm ${
              checked ? 'text-zinc-500 line-through' : 'text-zinc-200'
            }`}
          >
            {renderInlineFormatting(checkMatch[2])}
          </span>
        </button>
      );
      i++;
      continue;
    }

    // Blockquote / Rule Box
    if (trimmed.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={`qt-${i}`}
          className="rounded-r-xl border-l-2 border-[#FF4D00] bg-[#09090B] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200"
        >
          {renderInlineFormatting(trimmed.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Bullet List
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      blocks.push(
        <div key={`li-${i}`} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF4D00]" />
          <span className="min-w-0 flex-1 break-words text-sm text-zinc-200">
            {renderInlineFormatting(trimmed.slice(2))}
          </span>
        </div>
      );
      i++;
      continue;
    }

    // Standard Paragraph
    blocks.push(
      <p key={`p-${i}`} className="break-words text-sm leading-relaxed text-zinc-200">
        {renderInlineFormatting(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-2">{blocks}</div>;
};

// =========================================================================
// MAIN ADVANCED NOTES STUDIO
// =========================================================================

export const NotesStudio: React.FC<NotesStudioProps> = ({ ttsRate, ttsVoiceName }) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NoteCategory>('all');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('edit');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [lightboxAtt, setLightboxAtt] = useState<NoteAttachment | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Quick Convert Note Excerpt -> SM-2 Flashcard Modal
  const [showCardModal, setShowCardModal] = useState(false);
  const [quickWord, setQuickWord] = useState('');
  const [quickTr, setQuickTr] = useState('');
  const [quickSentence, setQuickSentence] = useState('');

  // Local drafts for 0ms lag-free typing
  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [categoryDraft, setCategoryDraft] = useState<NoteCategory>('grammar');
  const [tagsDraft, setTagsDraft] = useState('');
  const [attachmentsDraft, setAttachmentsDraft] = useState<NoteAttachment[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSaveRef = useRef<{
    noteId: string;
    title: string;
    content: string;
    category: NoteCategory;
    tagsRaw: string;
    attachments: NoteAttachment[];
  } | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const notes = useLiveQuery(() => db.notes.orderBy('updatedAt').reverse().toArray(), []) ?? [];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  // Immediate flush so switching notes or leaving tab NEVER loses a single character!
  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    const tags = pending.tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    await updateStudyNote(pending.noteId, {
      title: pending.title.trim() || 'Başlıksız Ders Notu',
      content: pending.content,
      category: pending.category,
      tags,
      attachments: pending.attachments,
    });
    setSaveStatus('saved');
  }, []);

  useEffect(() => {
    const onUnload = () => {
      void flushPendingSave();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      stopSpeaking();
      void flushPendingSave();
    };
  }, [flushPendingSave]);

  const sortedFilteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, search, categoryFilter]);

  const activeNote: StudyNote | null = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId]
  );

  // Sync drafts when switching selected note
  useEffect(() => {
    if (!activeNote) return;
    setTitleDraft(activeNote.title);
    setContentDraft(activeNote.content);
    setCategoryDraft(activeNote.category);
    setTagsDraft(activeNote.tags.join(', '));
    setAttachmentsDraft(activeNote.attachments ?? []);
    setSaveStatus('saved');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNote?.id]);

  const selectNoteSafely = async (id: string | null) => {
    await flushPendingSave();
    setActiveNoteId(id);
  };

  const scheduleAutoSave = (nextState: {
    noteId: string;
    title: string;
    content: string;
    category: NoteCategory;
    tagsRaw: string;
    attachments: NoteAttachment[];
  }) => {
    setSaveStatus('saving');
    pendingSaveRef.current = nextState;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void flushPendingSave();
    }, 350);
  };

  const handleCreateNew = async (template?: (typeof STARTER_TEMPLATES)[number]) => {
    await flushPendingSave();
    const created = await createStudyNote(
      template
        ? {
            title: template.title,
            content: template.content,
            category: template.category,
            tags: template.tags,
          }
        : {
            title: 'Yeni Ders Notu',
            content: '',
            category: categoryFilter === 'all' ? 'grammar' : categoryFilter,
          }
    );
    setActiveNoteId(created.id);
    setViewMode('edit');
  };

  const handleDeleteNote = async (note: StudyNote) => {
    if (!window.confirm(`"${note.title}" notunu silmek istiyor musunuz?`)) return;
    if (activeNoteId === note.id) {
      pendingSaveRef.current = null;
      setActiveNoteId(null);
    }
    await deleteStudyNote(note.id);
  };

  const handleTogglePin = async (note: StudyNote) => {
    await updateStudyNote(note.id, { isPinned: !note.isPinned });
  };

  const insertSnippet = (prefix: string, suffix: string = '') => {
    if (!activeNote) return;
    const el = textareaRef.current;
    const start = el?.selectionStart ?? contentDraft.length;
    const end = el?.selectionEnd ?? contentDraft.length;
    const selected = contentDraft.slice(start, end);
    const next =
      contentDraft.slice(0, start) + prefix + selected + suffix + contentDraft.slice(end);
    setContentDraft(next);
    scheduleAutoSave({
      noteId: activeNote.id,
      title: titleDraft,
      content: next,
      category: categoryDraft,
      tagsRaw: tagsDraft,
      attachments: attachmentsDraft,
    });
    if (el) {
      window.requestAnimationFrame(() => {
        el.focus();
        const cursor = start + prefix.length + selected.length;
        el.setSelectionRange(cursor, cursor);
      });
    }
  };

  // Embed image via File Picker, Drag & Drop, OR Ctrl+V Clipboard Paste!
  const embedImageFiles = async (files: FileList | File[]) => {
    if (!activeNote) return;
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setUploadingImg(true);
    try {
      let nextContent = contentDraft;
      const nextAttachments = [...attachmentsDraft];

      for (const file of imageFiles.slice(0, 5)) {
        const dataUrl = await compressImageFile(file, {
          maxDim: 1100,
          quality: 0.78,
          squareCrop: false,
        });
        const att: NoteAttachment = {
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name || `ekran-goruntusu-${nextAttachments.length + 1}.webp`,
          dataUrl,
          createdAt: Date.now(),
        };
        nextAttachments.push(att);

        const el = textareaRef.current;
        const pos = el?.selectionStart ?? nextContent.length;
        const mdImage = `\n![${att.name}](att:${att.id})\n`;
        nextContent = nextContent.slice(0, pos) + mdImage + nextContent.slice(pos);
      }

      setAttachmentsDraft(nextAttachments);
      setContentDraft(nextContent);
      scheduleAutoSave({
        noteId: activeNote.id,
        title: titleDraft,
        content: nextContent,
        category: categoryDraft,
        tagsRaw: tagsDraft,
        attachments: nextAttachments,
      });
      await flushPendingSave();
      showToast(`${imageFiles.length} görsel sıkıştırılıp nota eklendi!`);
    } catch {
      showToast('Görsel eklenirken bir hata oluştu.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedImages: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) pastedImages.push(f);
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      void embedImageFiles(pastedImages);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer?.files?.length) {
      void embedImageFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveAttachment = (attId: string) => {
    if (!activeNote) return;
    const nextAttachments = attachmentsDraft.filter((a) => a.id !== attId);
    const cleanedContent = contentDraft.replace(
      new RegExp(`\\n?!\\[[^\\]]*\\]\\(att:${attId}\\)\\n?`, 'g'),
      '\n'
    );
    setAttachmentsDraft(nextAttachments);
    setContentDraft(cleanedContent);
    scheduleAutoSave({
      noteId: activeNote.id,
      title: titleDraft,
      content: cleanedContent,
      category: categoryDraft,
      tagsRaw: tagsDraft,
      attachments: nextAttachments,
    });
  };

  const handleToggleChecklistLine = (lineIdx: number) => {
    if (!activeNote) return;
    const lines = contentDraft.split('\n');
    const target = lines[lineIdx];
    if (!target) return;
    if (/^(\s*-\s*)\[ \]/.test(target)) {
      lines[lineIdx] = target.replace(/^(\s*-\s*)\[ \]/, '$1[x]');
    } else if (/^(\s*-\s*)\[[xX]\]/.test(target)) {
      lines[lineIdx] = target.replace(/^(\s*-\s*)\[[xX]\]/, '$1[ ]');
    } else {
      return;
    }
    const next = lines.join('\n');
    setContentDraft(next);
    scheduleAutoSave({
      noteId: activeNote.id,
      title: titleDraft,
      content: next,
      category: categoryDraft,
      tagsRaw: tagsDraft,
      attachments: attachmentsDraft,
    });
  };

  const handleExportMarkdown = () => {
    if (!activeNote) return;
    const md = `# ${titleDraft}\n\n${contentDraft}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(titleDraft || 'lexicore-not').toLowerCase().replace(/[^a-z0-9ğüşöçı]+/gi, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyNote = async () => {
    try {
      await navigator.clipboard.writeText(`# ${titleDraft}\n\n${contentDraft}`);
      showToast('Not panoya kopyalandı!');
    } catch {
      // ignore
    }
  };

  const handleSaveQuickCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickWord.trim() || !quickSentence.trim()) return;
    await addWordCard({
      deckId: 'deck-context-mined',
      word: quickWord,
      translation: quickTr || quickWord,
      definition: quickTr || quickWord,
      contextSentence: quickSentence,
      source: 'manual',
    });
    setQuickWord('');
    setQuickTr('');
    setQuickSentence('');
    setShowCardModal(false);
    showToast('Notundan yeni SM-2 kartı oluşturuldu!');
  };

  const headingsToc = useMemo(() => {
    return contentDraft
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('# ') || l.startsWith('## '))
      .map((l) => l.replace(/^#+\s*/, ''))
      .slice(0, 8);
  }, [contentDraft]);

  const wordCount = useMemo(() => {
    const clean = contentDraft
      .replace(/!\[[^\]]*\]\(att:[^)]+\)/g, '')
      .trim();
    return clean ? clean.split(/\s+/).length : 0;
  }, [contentDraft]);

  return (
    <div className="animate-fade-in space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            Ders Notları Stüdyosu • Görsel + Tablo + Checklist
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            Gelişmiş Not Defteri
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void handleCreateNew()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#FF4D00] px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          Yeni Ders Notu
        </button>
      </div>

      {toast && (
        <div className="animate-slide-up rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300">
          {toast}
        </div>
      )}

      {/* Main Responsive Split Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Sidebar: Note List */}
        <div
          className={`min-w-0 space-y-3 lg:col-span-4 ${
            activeNote ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="card-surface space-y-2.5 rounded-2xl p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Not, konu veya etiket ara..."
                className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  categoryFilter === 'all'
                    ? 'bg-[#FF4D00] text-white'
                    : 'bg-[#09090B] text-zinc-400 hover:text-white'
                }`}
              >
                Tümü ({notes.length})
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryFilter(c.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    categoryFilter === c.id
                      ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                      : 'bg-[#09090B] text-zinc-400 hover:text-white'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {sortedFilteredNotes.length === 0 ? (
            <div className="card-surface space-y-3 rounded-2xl p-5 text-center">
              <FileText className="mx-auto h-7 w-7 text-zinc-600" />
              <div>
                <p className="text-sm font-bold text-zinc-200">Henüz ders notu yok</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Gramer tabloları, ekran görüntüleri, kontrol listeleri ve özetlerle hemen başla!
                </p>
              </div>
              <div className="space-y-1.5 pt-1">
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => void handleCreateNew(tpl)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:border-[#FF4D00] hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FF4D00]" />
                    <span className="truncate">{tpl.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {sortedFilteredNotes.map((note) => {
                const cat = CATEGORIES.find((c) => c.id === note.category) ?? CATEGORIES[5];
                const selected = note.id === activeNoteId;
                const imgCount = note.attachments?.length || 0;
                return (
                  <div
                    key={note.id}
                    onClick={() => void selectNoteSafely(note.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') void selectNoteSafely(note.id);
                    }}
                    className={`group flex w-full min-w-0 cursor-pointer flex-col gap-1.5 overflow-hidden rounded-2xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-[#FF4D00] bg-[#FF4D00]/10'
                        : 'border-[#27272A] bg-[#18181B] hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {note.isPinned && <Pin className="h-3.5 w-3.5 shrink-0 text-[#FF4D00]" />}
                        <h3 className="truncate text-sm font-bold text-white">{note.title}</h3>
                      </div>
                      <span
                        className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                        style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
                      >
                        {cat.label}
                      </span>
                    </div>
                    <p className="line-clamp-2 break-words text-xs text-zinc-400">
                      {note.content
                        .replace(/!\[[^\]]*\]\(att:[^)]+\)/g, ' [Görsel] ')
                        .replace(/[#>*`|=-]/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim() || 'Boş not...'}
                    </p>
                    <div className="flex items-center justify-between pt-1 font-mono text-[10px] text-zinc-500">
                      <span>
                        {new Date(note.updatedAt).toLocaleDateString('tr-TR')}
                        {imgCount > 0 ? ` · ${imgCount} görsel` : ''}
                      </span>
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(note)}
                          className={`rounded p-1 transition hover:bg-zinc-800 ${
                            note.isPinned ? 'text-[#FF4D00]' : 'text-zinc-500 hover:text-white'
                          }`}
                          title={note.isPinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(note)}
                          className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                          title="Notu sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Pane: Super-Advanced Document Studio */}
        <div
          className={`min-w-0 lg:col-span-8 ${activeNote ? 'block' : 'hidden lg:block'}`}
        >
          {!activeNote ? (
            <div className="card-surface flex min-h-[420px] flex-col items-center justify-center rounded-3xl p-8 text-center">
              <FileText className="h-10 w-10 text-zinc-700" />
              <h3 className="mt-3 text-base font-bold text-zinc-200">
                Bir not seçin veya yeni ders belgesi oluşturun
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-zinc-500">
                Ders tahtası fotoğrafları, ekran görüntüleri (<code className="text-zinc-300">Ctrl+V</code>),
                gramer tabloları ve kontrol listeleri ekleyin — tamamı cihaz içinde çevrimdışı ve
                VPS hesabınızla otomatik senkronize!
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateNew()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4D00] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#FF621F]"
                >
                  <Plus className="h-4 w-4" />
                  Boş Not Aç
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateNew(STARTER_TEMPLATES[0])}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-2.5 text-xs font-bold text-zinc-200 hover:border-[#FF4D00]"
                >
                  <Sparkles className="h-4 w-4 text-[#FF4D00]" />
                  Gramer Tablosu Şablonu
                </button>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDrop}
              className={`card-surface relative flex min-w-0 flex-col overflow-hidden rounded-3xl transition ${
                isDraggingFile ? 'ring-2 ring-[#FF4D00]' : ''
              }`}
            >
              {isDraggingFile && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#09090B]/85 backdrop-blur-sm">
                  <div className="rounded-2xl border-2 border-dashed border-[#FF4D00] px-6 py-5 text-center">
                    <ImagePlus className="mx-auto h-8 w-8 text-[#FF4D00]" />
                    <p className="mt-2 text-sm font-bold text-white">
                      Görseli nota eklemek için bırakın
                    </p>
                  </div>
                </div>
              )}

              {/* Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] px-3 py-2.5 sm:px-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void selectNoteSafely(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 text-xs font-semibold text-zinc-300 lg:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Notlar
                  </button>

                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
                    <Check
                      className={`h-3.5 w-3.5 ${
                        saveStatus === 'saved' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    />
                    {saveStatus === 'saved' ? 'Kaydedildi' : 'Kaydediliyor...'}
                  </span>
                </div>

                {/* View Mode Switcher + Actions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-[#27272A] bg-[#09090B] p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('edit')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                        viewMode === 'edit' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Edit3 className="h-3 w-3" />
                      Yaz
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('split')}
                      className={`hidden items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition md:inline-flex ${
                        viewMode === 'split' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Columns2 className="h-3 w-3" />
                      Bölünmüş
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('preview')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                        viewMode === 'preview' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      Oku
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCardModal(true)}
                    title="Bu nottan hızlı SM-2 kartı oluştur"
                    className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-300 transition hover:border-[#FF4D00] hover:text-[#FF4D00]"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        contentDraft
                          .replace(/!\[[^\]]*\]\(att:[^)]+\)/g, '')
                          .replace(/[#>*`|=-]/g, ' '),
                        { rate: ttsRate, voiceName: ttsVoiceName }
                      )
                    }
                    title="Notu sesli dinle"
                    className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-300 transition hover:border-[#FF4D00] hover:text-[#FF4D00]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyNote()}
                    title="Notu kopyala"
                    className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-300 transition hover:text-white"
                  >
                    <Copy className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    title="Markdown (.md) indir"
                    className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-300 transition hover:text-white"
                  >
                    <Download className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('preview');
                      window.setTimeout(() => window.print(), 120);
                    }}
                    title="Yazdır / PDF Kaydet"
                    className="hidden rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-300 transition hover:text-white sm:inline-flex"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Title, Category & Tags */}
              <div className="space-y-2.5 border-b border-[#27272A]/80 px-3.5 py-3.5 sm:px-5">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTitleDraft(next);
                    scheduleAutoSave({
                      noteId: activeNote.id,
                      title: next,
                      content: contentDraft,
                      category: categoryDraft,
                      tagsRaw: tagsDraft,
                      attachments: attachmentsDraft,
                    });
                  }}
                  placeholder="Ders konusu veya belge başlığı..."
                  className="w-full bg-transparent text-lg font-extrabold text-white placeholder-zinc-600 focus:outline-none sm:text-xl"
                />

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    value={categoryDraft}
                    onChange={(e) => {
                      const next = e.target.value as NoteCategory;
                      setCategoryDraft(next);
                      scheduleAutoSave({
                        noteId: activeNote.id,
                        title: titleDraft,
                        content: contentDraft,
                        category: next,
                        tagsRaw: tagsDraft,
                        attachments: attachmentsDraft,
                      });
                    }}
                    className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs font-semibold text-zinc-200 focus:border-[#FF4D00] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kategori: {c.label}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={tagsDraft}
                    onChange={(e) => {
                      const next = e.target.value;
                      setTagsDraft(next);
                      scheduleAutoSave({
                        noteId: activeNote.id,
                        title: titleDraft,
                        content: contentDraft,
                        category: categoryDraft,
                        tagsRaw: next,
                        attachments: attachmentsDraft,
                      });
                    }}
                    placeholder="Etiketler (virgülle): tenses, phrasal, ielts..."
                    className="min-w-0 flex-1 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                  />
                </div>

                {/* Automatic Table of Contents Pills */}
                {headingsToc.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="font-mono text-[10px] text-zinc-500">Bölümler:</span>
                    {headingsToc.map((h, idx) => (
                      <span
                        key={idx}
                        className="rounded bg-[#09090B] px-2 py-0.5 font-mono text-[10px] text-zinc-400 ring-1 ring-[#27272A]"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Rich Formatting & Image Upload Toolbar */}
              {viewMode !== 'preview' && (
                <div className="flex flex-wrap items-center gap-1 border-b border-[#27272A]/70 bg-[#09090B]/50 px-3 py-2 sm:px-5">
                  <button
                    type="button"
                    onClick={() => insertSnippet('\n## ')}
                    title="Başlık"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <Heading2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Başlık</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('**', '**')}
                    title="Kalın"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('*', '*')}
                    title="İtalik"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('==', '==')}
                    title="Vurgula (Highlight)"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-[#FF4D00]"
                  >
                    <Highlighter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('`', '`')}
                    title="Kalıp / Kod"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <Code className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('\n- ')}
                    title="Madde Listesi"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('\n- [ ] ')}
                    title="Kontrol Listesi (Checkbox)"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-emerald-400"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertSnippet(
                        '\n| Başlık 1 | Başlık 2 | Örnek |\n| --- | --- | --- |\n| ... | ... | ... |\n'
                      )
                    }
                    title="Gramer / Karşılaştırma Tablosu Ekle"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-sky-400"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('\n> ')}
                    title="Örnek / Kural Kutusu"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <Quote className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-1 h-4 w-px bg-[#27272A]" />

                  <button
                    type="button"
                    disabled={uploadingImg}
                    onClick={() => imgInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FF4D00]/15 px-2.5 py-1 text-[11px] font-bold text-[#FF4D00] transition hover:bg-[#FF4D00] hover:text-white"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploadingImg ? 'Ekleniyor...' : 'Görsel Ekle'}
                  </button>
                  <input
                    ref={imgInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={(e) => {
                      if (e.target.files?.length) void embedImageFiles(e.target.files);
                      if (imgInputRef.current) imgInputRef.current.value = '';
                    }}
                    className="hidden"
                  />
                </div>
              )}

              {/* Editor / Split / Preview Body */}
              <div
                className={`grid flex-1 ${
                  viewMode === 'split'
                    ? 'grid-cols-1 divide-y divide-[#27272A] md:grid-cols-2 md:divide-x md:divide-y-0'
                    : 'grid-cols-1'
                }`}
              >
                {viewMode !== 'preview' && (
                  <div className="p-3.5 sm:p-5">
                    <textarea
                      ref={textareaRef}
                      rows={16}
                      value={contentDraft}
                      onPaste={handlePaste}
                      onChange={(e) => {
                        const next = e.target.value;
                        setContentDraft(next);
                        scheduleAutoSave({
                          noteId: activeNote.id,
                          title: titleDraft,
                          content: next,
                          category: categoryDraft,
                          tagsRaw: tagsDraft,
                          attachments: attachmentsDraft,
                        });
                      }}
                      placeholder="Ders notlarını yaz... İpucu: Ctrl+V ile ekran görüntüsü yapıştırabilir veya sürükleyip bırakabilirsin!"
                      className="min-h-[340px] w-full resize-y bg-transparent font-sans text-sm leading-relaxed text-zinc-100 placeholder-zinc-600 focus:outline-none"
                    />
                  </div>
                )}

                {viewMode !== 'edit' && (
                  <div className="min-h-[340px] overflow-y-auto bg-[#09090B]/30 p-3.5 sm:p-5">
                    <RichNotePreview
                      content={contentDraft}
                      attachments={attachmentsDraft}
                      onToggleChecklistLine={handleToggleChecklistLine}
                      onZoomImage={setLightboxAtt}
                    />
                  </div>
                )}
              </div>

              {/* Attached Images Strip */}
              {attachmentsDraft.length > 0 && (
                <div className="border-t border-[#27272A]/80 bg-[#09090B]/50 px-3.5 py-2.5 sm:px-5">
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Ekli Ders Görselleri ({attachmentsDraft.length})
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {attachmentsDraft.map((att) => (
                      <div
                        key={att.id}
                        className="group relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#27272A] bg-black"
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          onClick={() => setLightboxAtt(att)}
                          className="h-full w-full cursor-pointer object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att.id)}
                          title="Görseli kaldır"
                          className="absolute right-1 top-1 rounded-full bg-black/80 p-0.5 text-zinc-300 hover:bg-rose-600 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#27272A]/70 bg-[#09090B]/40 px-4 py-2 font-mono text-[10px] text-zinc-500">
                <span>
                  {wordCount} kelime · {attachmentsDraft.length} görsel
                </span>
                <span>Ctrl+V ile görsel yapıştır • Otomatik VPS Sync</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Fullscreen Image Modal */}
      {lightboxAtt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxAtt(null)}
        >
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxAtt(null)}
              className="absolute -right-2 -top-10 rounded-xl bg-zinc-800 p-2 text-white hover:bg-[#FF4D00]"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxAtt.dataUrl}
              alt={lightboxAtt.name}
              className="max-h-[85vh] max-w-full rounded-2xl border border-[#27272A] object-contain"
            />
            <p className="mt-2 text-center font-mono text-xs text-zinc-400">{lightboxAtt.name}</p>
          </div>
        </div>
      )}

      {/* Quick Convert Excerpt to SM-2 Flashcard Modal */}
      {showCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowCardModal(false)}
        >
          <form
            onSubmit={handleSaveQuickCard}
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-up w-full max-w-md space-y-3 rounded-2xl border border-[#27272A] bg-[#18181B] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Nottan SM-2 Kartı Oluştur</h3>
              <button
                type="button"
                onClick={() => setShowCardModal(false)}
                className="rounded p-1 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={quickWord}
              onChange={(e) => setQuickWord(e.target.value)}
              placeholder="İngilizce kelime veya kalıp *"
              className="w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
            />
            <input
              type="text"
              value={quickTr}
              onChange={(e) => setQuickTr(e.target.value)}
              placeholder="Türkçe anlamı"
              className="w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
            />
            <textarea
              rows={2}
              required
              value={quickSentence}
              onChange={(e) => setQuickSentence(e.target.value)}
              placeholder="Notundaki örnek İngilizce cümle *"
              className="w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#FF4D00] py-2.5 text-xs font-bold text-white hover:bg-[#FF621F]"
            >
              SM-2 Havuzuna Kaydet
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
