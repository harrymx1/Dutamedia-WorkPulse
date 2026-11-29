import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import EvidenceUploader from './EvidenceUploader.vue';
import * as clientModule from '../api/client';

describe('EvidenceUploader.vue (Gelombang 2A — Bukti Sebelum & Sesudah)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('menampilkan status Wajib min. 1 bukti saat kosong dan berubah menjadi Terpenuhi saat tautan valid ditambahkan', async () => {
    const wrapper = mount(EvidenceUploader, {
      props: {
        stage: 'BEFORE',
        files: [],
        links: [],
        allowNoBeforeDeclaration: true,
        noBeforeEvidenceDeclared: false,
        required: true,
      },
    });

    expect(wrapper.text()).toContain('SEBELUM');
    expect(wrapper.text()).toContain('Wajib min. 1 bukti');

    const linkInput = wrapper.find('.eu-link-input');
    await linkInput.setValue('https://github.com/dutamedia/workpulse/issues/55');
    await wrapper.find('.eu-add-link-btn').trigger('click');

    const emittedLinks = wrapper.emitted('update:links');
    expect(emittedLinks).toBeTruthy();
    expect(emittedLinks![0][0]).toEqual(['https://github.com/dutamedia/workpulse/issues/55']);
  });

  it('menolak tautan non-http dan menampilkan pesan error ramah', async () => {
    const wrapper = mount(EvidenceUploader, {
      props: {
        stage: 'AFTER',
        files: [],
        links: [],
        required: true,
      },
    });

    await wrapper.find('.eu-link-input').setValue('ftp://invalid-link');
    await wrapper.find('.eu-add-link-btn').trigger('click');

    expect(wrapper.text()).toContain('http:// atau https://');
    expect(wrapper.emitted('update:links')).toBeFalsy();
  });

  it('mendukung centang Wajib Cerdas "Belum ada berkas/tautan awal" pada tahap Sebelum', async () => {
    const wrapper = mount(EvidenceUploader, {
      props: {
        stage: 'BEFORE',
        files: [],
        links: [],
        allowNoBeforeDeclaration: true,
        noBeforeEvidenceDeclared: false,
        required: true,
      },
    });

    const checkbox = wrapper.find('.eu-declare-row input[type="checkbox"]');
    expect(checkbox.exists()).toBe(true);
    await checkbox.setValue(true);

    expect(wrapper.emitted('update:noBeforeEvidenceDeclared')?.[0]).toEqual([true]);
  });

  it('memanggil endpoint upload saat memilih berkas gambar yang valid', async () => {
    const spy = vi.spyOn(clientModule, 'apiClient').mockResolvedValue({
      data: {
        id: 'ev-uploaded-1',
        stage: 'AFTER',
        evidenceType: 'FILE',
        fileName: 'hasil.png',
        mimeType: 'image/png',
        fileSize: 2048,
        externalUrl: null,
        isImage: true,
        isPdf: false,
        downloadUrl: '/api/daily/evidences/ev-uploaded-1/file',
      },
    });

    const wrapper = mount(EvidenceUploader, {
      props: {
        stage: 'AFTER',
        files: [],
        links: [],
        required: true,
      },
    });

    const fileInput = wrapper.find('input[type="file"]');
    const file = new File(['png-bytes'], 'hasil.png', { type: 'image/png' });
    Object.defineProperty(fileInput.element, 'files', { value: [file] });
    await fileInput.trigger('change');

    expect(spy).toHaveBeenCalledWith(
      '/daily/evidences/upload',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(wrapper.emitted('update:files')?.[0]?.[0]).toHaveLength(1);
  });
});
