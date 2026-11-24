import {
  ConflictException, Injectable, Logger, ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnswerStyle, SubmitAssistantFeedbackDto } from './dto/assistant-management.dto';

interface SettingsRow {
  answer_style: AnswerStyle;
  updated_at: string;
}

interface FeedbackCountRow {
  source: 'faq' | 'summary';
  reason: 'too_long' | 'not_helpful';
  total: number;
}

@Injectable()
export class AssistantManagementService {
  private readonly logger = new Logger(AssistantManagementService.name);

  constructor(private readonly config: ConfigService) {}

  async getSettings(): Promise<{ answerStyle: AnswerStyle; updatedAt: string }> {
    const rows = await this.rest<SettingsRow>('assistant_settings', {
      select: 'answer_style,updated_at', id: 'eq.1', limit: '1',
    });
    if (!rows[0]) throw new ServiceUnavailableException('Assistant settings are not installed.');
    return this.toSettings(rows[0]);
  }

  async updateSettings(answerStyle: AnswerStyle, expectedUpdatedAt: string, userId: string) {
    const rows = await this.rest<SettingsRow>('assistant_settings', {
      id: 'eq.1',
      updated_at: `eq.${expectedUpdatedAt}`,
      select: 'answer_style,updated_at',
    }, 'PATCH', {
      answer_style: answerStyle,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    });
    if (!rows[0]) throw new ConflictException('Assistant settings changed. Reload before saving.');
    return this.toSettings(rows[0]);
  }

  async submitFeedback(userId: string, input: SubmitAssistantFeedbackDto) {
    await this.rest('assistant_feedback', {
      on_conflict: 'user_id,response_id,source',
      select: 'id',
    }, 'POST', {
      user_id: userId,
      response_id: input.responseId,
      source: input.source,
      reason: input.reason,
      updated_at: new Date().toISOString(),
    }, 'resolution=merge-duplicates,return=representation');
    return { recorded: true };
  }

  async getFeedbackCounts() {
    const rows = await this.rest<FeedbackCountRow>(
      'rpc/assistant_feedback_counts', {}, 'POST', {},
    );
    return rows.map((row) => ({
      source: row.source,
      reason: row.reason,
      count: Number(row.total),
    }));
  }

  private toSettings(row: SettingsRow) {
    return { answerStyle: row.answer_style, updatedAt: row.updated_at };
  }

  private async rest<T>(
    path: string,
    params: Record<string, string>,
    method: 'GET' | 'POST' | 'PATCH' = 'GET',
    body?: Record<string, unknown>,
    prefer = 'return=representation',
  ): Promise<T[]> {
    const url = this.config.get<string>('app.semantic.supabaseUrl', '');
    const key = this.config.get<string>('app.semantic.supabaseServiceRoleKey', '');
    if (!url || !key) throw new ServiceUnavailableException('Assistant storage is not configured.');
    let response: Response;
    try {
      response = await fetch(`${url}/rest/v1/${path}?${new URLSearchParams(params)}`, {
        method,
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: prefer,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      this.logger.error('Assistant storage request failed');
      throw new ServiceUnavailableException('Assistant storage is unavailable.');
    }
    if (!response.ok) {
      this.logger.error(`Assistant storage returned HTTP ${response.status}`);
      throw new ServiceUnavailableException('Assistant storage request failed.');
    }
    try {
      const text = await response.text();
      const rows: unknown = text ? JSON.parse(text) : [];
      if (!Array.isArray(rows)) throw new Error('Expected an array');
      return rows as T[];
    } catch {
      this.logger.error('Assistant storage returned an invalid response');
      throw new ServiceUnavailableException('Assistant storage returned an invalid response.');
    }
  }
}
