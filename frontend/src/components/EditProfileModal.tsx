import React, { useEffect, useState } from 'react';
import { uploadMediaFile, usersApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from './Avatar';
import { CameraIcon, CloseIcon, TrashIcon } from './Icons';

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function EditProfileModal({ open, onClose, onSaved }: EditProfileModalProps) {
  const { currentUser, setCurrentUser } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [work, setWork] = useState('');
  const [education, setEducation] = useState('');
  const [location, setLocation] = useState('');
  const [hometown, setHometown] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !currentUser) return;
    setFullName(currentUser.full_name || '');
    setBio(currentUser.bio || '');
    setWork(currentUser.work || '');
    setEducation(currentUser.education || '');
    setLocation(currentUser.location || '');
    setHometown(currentUser.hometown || '');
    setIsPrivate(currentUser.is_private);
  }, [open, currentUser]);

  if (!open || !currentUser) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadMediaFile(file);
      const updated = await usersApi.updateMe({ avatar_url: uploaded.url });
      setCurrentUser(updated);
      onSaved();
      showToast('Profile picture updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update avatar', true);
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      const updated = await usersApi.deleteAvatar();
      setCurrentUser(updated);
      onSaved();
      showToast('Profile picture removed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove avatar', true);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const uploaded = await uploadMediaFile(file);
      const updated = await usersApi.updateMe({ cover_url: uploaded.url });
      setCurrentUser(updated);
      onSaved();
      showToast('Cover photo updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update cover', true);
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleRemoveCover = async () => {
    try {
      const updated = await usersApi.deleteCover();
      setCurrentUser(updated);
      onSaved();
      showToast('Cover photo removed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove cover', true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await usersApi.updateMe({
        full_name: fullName.trim() || null,
        bio: bio.trim() || null,
        work: work.trim() || null,
        education: education.trim() || null,
        location: location.trim() || null,
        hometown: hometown.trim() || null,
        is_private: isPrivate,
      });
      setCurrentUser(updated);
      onSaved();
      showToast('Profile updated');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="profile-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-[680px] max-h-[90vh] bg-white rounded-xl shadow-2xl border border-[#dddfe2] flex flex-col overflow-hidden">
        <div className="relative py-4 px-5 border-b border-[#e4e6eb] text-center shrink-0">
          <h3 className="font-bold text-xl text-[#050505]">Edit profile</h3>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-6">
          {/* Profile Picture Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-[#050505]">Profile picture</h4>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-md text-sm font-semibold text-[#1877f2] hover:bg-[#e7f3ff] transition inline-flex items-center gap-1.5">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarUpload(e)}
                  />
                  <CameraIcon className="w-4 h-4" />
                  <span>{uploadingAvatar ? 'Uploading...' : 'Edit'}</span>
                </label>
                {currentUser.avatar_url && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveAvatar()}
                    className="px-3 py-1.5 rounded-md text-sm font-semibold text-rose-600 hover:bg-rose-50 transition inline-flex items-center gap-1"
                  >
                    <TrashIcon className="w-4 h-4" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
            <div className="flex justify-center">
              <Avatar
                src={currentUser.avatar_url}
                name={currentUser.full_name || currentUser.username}
                sizeClass="w-36 h-36"
                textClass="text-3xl"
                className="border-4 border-[#f0f2f5]"
              />
            </div>
          </section>

          {/* Cover Photo Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-[#050505]">Cover photo</h4>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-md text-sm font-semibold text-[#1877f2] hover:bg-[#e7f3ff] transition inline-flex items-center gap-1.5">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleCoverUpload(e)}
                  />
                  <CameraIcon className="w-4 h-4" />
                  <span>{uploadingCover ? 'Uploading...' : 'Edit'}</span>
                </label>
                {currentUser.cover_url && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveCover()}
                    className="px-3 py-1.5 rounded-md text-sm font-semibold text-rose-600 hover:bg-rose-50 transition inline-flex items-center gap-1"
                  >
                    <TrashIcon className="w-4 h-4" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
            <div className="w-full h-44 rounded-xl overflow-hidden bg-[#f0f2f5] flex items-center justify-center">
              {currentUser.cover_url ? (
                <img
                  src={currentUser.cover_url}
                  alt="Cover preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-sm text-[#65676b]">No cover photo selected</span>
              )}
            </div>
          </section>

          {/* Bio & Details */}
          <section className="space-y-3 pt-2 border-t border-[#e4e6eb]">
            <h4 className="text-lg font-bold text-[#050505]">Customize your Intro</h4>

            <div>
              <label className="block text-xs font-semibold text-[#65676b] mb-1">
                Full name
              </label>
              <input
                type="text"
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#65676b] mb-1">
                Bio
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Describe who you are..."
                className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2] resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#65676b] mb-1">
                  Work
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={work}
                  onChange={(e) => setWork(e.target.value)}
                  placeholder="Workplace or role"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676b] mb-1">
                  Education
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="School or university"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676b] mb-1">
                  Lives in
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Current city"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676b] mb-1">
                  From
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={hometown}
                  onChange={(e) => setHometown(e.target.value)}
                  placeholder="Hometown"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-lg bg-[#f0f2f5] cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#050505]">Private Account</div>
                <div className="text-xs text-[#65676b]">
                  Require approval before people can follow you
                </div>
              </div>
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="w-4 h-4 accent-[#1877f2]"
              />
            </label>
          </section>

          <div className="pt-3 border-t border-[#e4e6eb] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-sm font-semibold text-[#050505]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-50 text-sm font-semibold text-white"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
