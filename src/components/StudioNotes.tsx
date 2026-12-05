/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, FormEvent } from "react";
import { StudioNote } from "../types";
import {
  Plus,
  Trash2,
  AlertTriangle,
  CheckSquare,
  Wrench,
  HelpCircle,
  Flame,
  StickyNote,
  Check,
  Search,
  X
} from "lucide-react";

interface StudioNotesProps {
  notes: StudioNote[];
  onAddNote: (note: StudioNote) => void;
  onDeleteNote: (id: string) => void;
  onUpdateNote: (updatedNote: StudioNote) => void;
}

export default function StudioNotes({
  notes,
  onAddNote,
  onDeleteNote,
  onUpdateNote
}: StudioNotesProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<"maintenance" | "modification" | "general" | "urgent">(
    "general"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("All");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingContent, setEditingContent] = useState("");
  const [editingCategory, setEditingCategory] = useState<
    "maintenance" | "modification" | "general" | "urgent"
  >("general");

  const handleCreateNote = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    const newNote: StudioNote = {
      id: "note_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8),
      title: title.trim(),
      content: content.trim(),
      category,
      updatedAt: new Date().toISOString()
    };

    onAddNote(newNote);
    setTitle("");
    setContent("");
    setCategory("general");
  };

  const handleStartEdit = (note: StudioNote) => {
    setEditingId(note.id);
    setEditingTitle(note.title);
    setEditingContent(note.content);
    setEditingCategory(note.category);
  };

  const handleSaveEdit = () => {
    if (!editingId || !editingTitle.trim() || !editingContent.trim()) return;

    const updated: StudioNote = {
      id: editingId,
      title: editingTitle.trim(),
      content: editingContent.trim(),
      category: editingCategory,
      updatedAt: new Date().toISOString()
    };

    onUpdateNote(updated);
    setEditingId(null);
  };

  const getCategoryTheme = (cat: string) => {
    switch (cat) {
      case "urgent":
        return {
          bg: "bg-rose-50/60",
          border: "border-rose-200",
          accent: "text-rose-700",
          label: "Urgent Audit",
          icon: <Flame className="h-4 w-4 text-rose-600" />
        };
      case "maintenance":
        return {
          bg: "bg-amber-50/60",
          border: "border-amber-200",
          accent: "text-amber-800",
          label: "Rack Calibration",
          icon: <Wrench className="h-4 w-4 text-amber-600" />
        };
      case "modification":
        return {
          bg: "bg-teal-50/60",
          border: "border-teal-200",
          accent: "text-teal-800",
          label: "Studio Upgrade",
          icon: <CheckSquare className="h-4 w-4 text-teal-600" />
        };
      default:
        return {
          bg: "bg-white",
          border: "border-slate-200",
          accent: "text-indigo-700",
          label: "General Memo",
          icon: <HelpCircle className="h-4 w-4 text-indigo-600" />
        };
    }
  };

  const filteredNotes = notes.filter((n) => {
    const matchesCategory = activeFilter === "All" || n.category === activeFilter;
    const matchesSearch =
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.content.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 relative z-10">
      {/* LEFT COLUMN: NOTE CREATOR */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm self-start">
        <div className="flex items-center gap-3 mb-5 pb-3.5 border-b border-slate-200">
          <div className="h-10 w-10 bg-teal-50 rounded-xl flex items-center justify-center border border-teal-200 shrink-0">
            <StickyNote className="h-5 w-5 text-teal-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">Scratchpad</h2>
            <p className="text-xs text-slate-500">Hardware logs &amp; studio upgrades</p>
          </div>
        </div>

        <form onSubmit={handleCreateNote} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Note Subject / Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Mic cable replace, AC filter"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm input-interactive focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Maintenance Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm input-interactive cursor-pointer"
            >
              <option value="general">General Memo</option>
              <option value="maintenance">Rack Calibration</option>
              <option value="modification">Studio Upgrade</option>
              <option value="urgent">Urgent Audit</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Memo Details
            </label>
            <textarea
              required
              rows={4}
              placeholder="Log diagnostic notes, tasks, or hardware part numbers..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm input-interactive focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            <span>Save Memo Note</span>
          </button>
        </form>
      </div>

      {/* RIGHT COLUMN: STICKY NOTES CONSOLE */}
      <div className="lg:col-span-8 space-y-4">
        {/* FILTERS AND SEARCH */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3.5">
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search scratchpad memos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs sm:text-sm input-interactive focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
            {["All", "general", "maintenance", "modification", "urgent"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveFilter(cat)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors capitalize cursor-pointer border ${
                  activeFilter === cat
                    ? "bg-teal-600 border-teal-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                {cat === "All" ? "All Notes" : cat}
              </button>
            ))}
          </div>
        </div>

        {/* STICKY NOTES GRID */}
        {filteredNotes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm">
            <AlertTriangle className="h-9 w-9 text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-800 font-bold">Workspace scratchpad is empty</p>
            <p className="text-xs text-slate-500 mt-1">
              No pending maintenance items match your current filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotes.map((note) => {
              const theme = getCategoryTheme(note.category);
              const isEditing = editingId === note.id;

              return (
                <div
                  key={note.id}
                  id={`note-card-${note.id}`}
                  className={`rounded-2xl p-5 border shadow-sm flex flex-col justify-between gap-4 transition-colors ${theme.bg} ${theme.border}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {theme.icon}
                        <span className={`text-[11px] uppercase tracking-wider font-bold ${theme.accent}`}>
                          {theme.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">
                        {new Date(note.updatedAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric"
                        })}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                        <select
                          value={editingCategory}
                          onChange={(e) => setEditingCategory(e.target.value as any)}
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        >
                          <option value="general">General Memo</option>
                          <option value="maintenance">Rack Calibration</option>
                          <option value="modification">Studio Upgrade</option>
                          <option value="urgent">Urgent Audit</option>
                        </select>
                        <textarea
                          rows={4}
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-left">
                        <h4 className="text-sm font-bold text-slate-900 tracking-tight">{note.title}</h4>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-200/80 pt-3 flex items-center justify-between">
                    {isEditing ? (
                      <div className="flex gap-2 w-full">
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="flex-1 bg-teal-600 hover:bg-teal-700 text-white text-xs py-1.5 rounded-lg flex items-center justify-center gap-1 font-semibold transition-colors cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" /> Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-900 rounded-lg transition-colors text-xs cursor-pointer flex items-center gap-1"
                        >
                          <X className="h-3.5 w-3.5" /> Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(note)}
                          className="text-xs text-slate-600 hover:text-teal-700 font-semibold transition-colors cursor-pointer"
                        >
                          Edit note
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          className="p-1.5 rounded-lg bg-white/80 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                          title="Delete memo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
