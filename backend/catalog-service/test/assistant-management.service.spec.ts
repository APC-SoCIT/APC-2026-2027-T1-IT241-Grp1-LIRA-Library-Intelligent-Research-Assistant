import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssistantManagementService } from '../src/chatbot/assistant-management.service';

describe('AssistantManagementService', () => {
  const originalFetch = global.fetch;
  const service = new AssistantManagementService({
    get: (key: string) => ({
      'app.semantic.supabaseUrl': 'https://project.supabase.co',
      'app.semantic.supabaseServiceRoleKey': 'service-role-key',
    }[key]),
  } as unknown as ConfigService);

  afterEach(() => { global.fetch = originalFetch; });

  it('uses the stored style and exact timestamp when updating librarian settings', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify([{ answer_style: 'standard', updated_at: '2026-11-25T01:00:00Z' }]),
    }) as jest.Mock;
    const updated = await service.updateSettings('standard', '2026-11-25T00:00:00Z', 'librarian-id');
    expect(updated.answerStyle).toBe('standard');
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toContain('updated_at=eq.2026-11-25T00%3A00%3A00Z');
    expect(JSON.parse(options.body)).toMatchObject({ answer_style: 'standard', updated_by: 'librarian-id' });
    expect(options.headers.apikey).toBe('service-role-key');
  });

  it('rejects a stale settings write', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => '[]' }) as jest.Mock;
    await expect(service.updateSettings('brief', '2026-11-25T00:00:00Z', 'librarian-id'))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('stores only feedback metadata for the verified user', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => '[{"id":"feedback-id"}]' }) as jest.Mock;
    await service.submitFeedback('verified-user-id', {
      responseId: '51f93ed8-925d-4c76-9ebf-45b9e62630cb', source: 'faq', reason: 'too_long',
    });
    const [, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(JSON.parse(options.body)).toMatchObject({ user_id: 'verified-user-id', source: 'faq', reason: 'too_long' });
    expect(options.body).not.toContain('question');
  });
});
