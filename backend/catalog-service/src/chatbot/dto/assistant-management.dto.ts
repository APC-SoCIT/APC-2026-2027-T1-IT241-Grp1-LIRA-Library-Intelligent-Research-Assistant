import { IsIn, IsISO8601, IsUUID } from 'class-validator';
import { AskFaqDto } from './ask-faq.dto';

export const answerStyles = ['brief', 'standard', 'detailed'] as const;
export type AnswerStyle = (typeof answerStyles)[number];

export class UpdateAssistantSettingsDto {
  @IsIn(answerStyles)
  answerStyle!: AnswerStyle;

  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;
}

export class TestAssistantDto extends AskFaqDto {
  @IsIn(answerStyles)
  answerStyle!: AnswerStyle;
}

export class SubmitAssistantFeedbackDto {
  @IsUUID('4')
  responseId!: string;

  @IsIn(['faq', 'summary'])
  source!: 'faq' | 'summary';

  @IsIn(['too_long', 'not_helpful'])
  reason!: 'too_long' | 'not_helpful';
}
