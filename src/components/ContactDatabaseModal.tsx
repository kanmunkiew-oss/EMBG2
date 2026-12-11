import React, { useState } from 'react';
import {
  Check,
  Edit3,
  LogIn,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ContactInput, ContactRecord } from '../types/costing';

interface ContactDatabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  contacts: ContactRecord[];
  currentAttn: string;
  onSelectContact: (contact: ContactRecord) => void;
  onAddContact: (input: ContactInput) => Promise<void>;
  onUpdateContact: (id: string, input: ContactInput) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  isLoading: boolean;
  errorMessage: string | null;
}

const EMPTY_FORM: ContactInput = {
  name: '',
  company: '',
  phone: '',
  note: '',
};

export const ContactDatabaseModal: React.FC<ContactDatabaseModalProps> = ({
  isOpen,
  onClose,
  contacts,
  currentAttn,
  onSelectContact,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  userEmail,
  onSignIn,
  onSignOut,
  isLoading,
  errorMessage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactInput>(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const filtered = contacts.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
  });

  const handleStartEdit = (contact: ContactRecord) => {
    setEditingId(contact.id);
    setForm({
      name: contact.name,
      company: contact.company,
      phone: contact.phone,
      note: contact.note,
    });
    setLocalError(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setLocalError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setLocalError('กรุณากรอกชื่อผู้ติดต่อ (Attn)');
      return;
    }
    setIsSubmitting(true);
    setLocalError(null);
    try {
      if (editingId) {
        await onUpdateContact(editingId, form);
        setEditingId(null);
      } else {
        await onAddContact(form);
      }
      setForm(EMPTY_FORM);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-db-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="contact-db-title" className="font-display text-lg font-bold text-slate-900">
              ฐานข้อมูลผู้ติดต่อ (Attn: ชื่อผู้ติดต่อ)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              บันทึกและเลือกชื่อผู้ติดต่อสำหรับใบเสนอราคาได้ทันที
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Cloud Account Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-6 py-2.5 text-xs">
          {userEmail ? (
            <>
              <div className="flex items-center gap-2 text-slate-700">
                <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  เชื่อมต่อฐานข้อมูล Cloud แล้ว: <strong className="text-slate-900">{userEmail}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ออกจากระบบ</span>
              </button>
            </>
          ) : (
            <>
              <span className="text-slate-600">
                กำลังบันทึกในเครื่องเบราว์เซอร์ — เข้าสู่ระบบ Google เพื่อซิงค์ฐานข้อมูลผู้ติดต่อออนไลน์
              </span>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เข้าสู่ระบบ Google (Cloud DB)</span>
              </button>
            </>
          )}
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 divide-y divide-slate-200 overflow-y-auto md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Left: Add / Edit Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 p-5 md:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingId ? 'แก้ไขข้อมูลผู้ติดต่อ' : 'เพิ่มผู้ติดต่อใหม่'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  ยกเลิก
                </button>
              )}
            </div>

            <div>
              <label htmlFor="contact-name" className="mb-1 block text-xs font-medium text-slate-700">
                ชื่อผู้ติดต่อ (Attn) <span className="text-red-500">*</span>
              </label>
              <input
                id="contact-name"
                type="text"
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="เช่น K.Euamporn Peungbang(Au)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label htmlFor="contact-company" className="mb-1 block text-xs font-medium text-slate-700">
                บริษัท / แบรนด์ลูกค้า
              </label>
              <input
                id="contact-company"
                type="text"
                maxLength={120}
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="เช่น Fanatic"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label htmlFor="contact-phone" className="mb-1 block text-xs font-medium text-slate-700">
                เบอร์โทร / LINE
              </label>
              <input
                id="contact-phone"
                type="text"
                maxLength={40}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="เช่น 08x-xxx-xxxx"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label htmlFor="contact-note" className="mb-1 block text-xs font-medium text-slate-700">
                หมายเหตุเพิ่มเติม
              </label>
              <textarea
                id="contact-note"
                rows={2}
                maxLength={300}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="รายละเอียดหรือตำแหน่งงานประจำ..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            {(localError || errorMessage) && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {localError || errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              {editingId ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'อัปเดตผู้ติดต่อ'}</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'เพิ่มเข้าฐานข้อมูล'}</span>
                </>
              )}
            </button>
          </form>

          {/* Right: Contact List */}
          <div className="flex flex-col p-5 md:col-span-7">
            <div className="relative mb-3">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อผู้ติดต่อ, บริษัท หรือเบอร์โทร..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1 min-h-[220px] max-h-[380px]">
              {isLoading ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  กำลังโหลดรายชื่อผู้ติดต่อ...
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 px-4 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    {contacts.length === 0
                      ? 'ยังไม่มีรายชื่อผู้ติดต่อในฐานข้อมูล'
                      : `ไม่พบรายชื่อที่ตรงกับ "${searchQuery}"`}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    เพิ่มชื่อผู้ติดต่อจากแบบฟอร์มด้านซ้ายเพื่อเรียกใช้ในใบเสนอราคาครั้งถัดไป
                  </p>
                </div>
              ) : (
                filtered.map((contact) => {
                  const isSelected =
                    currentAttn.trim().toLowerCase() === contact.name.trim().toLowerCase();
                  return (
                    <div
                      key={contact.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectContact(contact);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {contact.name}
                          </span>
                          {contact.company && (
                            <span className="truncate text-xs text-slate-500">
                              ({contact.company})
                            </span>
                          )}
                        </div>
                        {(contact.phone || contact.note) && (
                          <div className="mt-0.5 truncate text-xs text-slate-500">
                            {contact.phone && <span className="font-mono">{contact.phone}</span>}
                            {contact.phone && contact.note && <span> · </span>}
                            {contact.note && <span>{contact.note}</span>}
                          </div>
                        )}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectContact(contact);
                            onClose();
                          }}
                          className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                        >
                          เลือกใช้
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(contact)}
                          aria-label="แก้ไขผู้ติดต่อ"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteContact(contact.id)}
                          aria-label="ลบผู้ติดต่อ"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
