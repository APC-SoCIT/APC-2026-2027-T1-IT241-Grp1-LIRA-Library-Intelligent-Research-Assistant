import { Body, Controller, Get, Header, Post, Put, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedUserGuard, AuthenticatedUserRequest } from '../shared/authenticated-user.guard';
import { LibrarianGuard, LibrarianRequest } from '../shared/librarian.guard';
import { AssistantManagementService } from './assistant-management.service';
import {
  SubmitAssistantFeedbackDto, TestAssistantDto, UpdateAssistantSettingsDto,
} from './dto/assistant-management.dto';
import { FaqChatbotService } from './faq-chatbot.service';

@Controller('api/librarian/assistant')
@UseGuards(LibrarianGuard)
export class LibrarianAssistantController {
  constructor(
    private readonly management: AssistantManagementService,
    private readonly chatbot: FaqChatbotService,
  ) {}

  @Get('settings')
  @Header('Cache-Control', 'no-store')
  getSettings() {
    return this.management.getSettings();
  }

  @Put('settings')
  @Header('Cache-Control', 'no-store')
  updateSettings(@Body() input: UpdateAssistantSettingsDto, @Req() request: LibrarianRequest) {
    return this.management.updateSettings(
      input.answerStyle, input.expectedUpdatedAt, request.librarianUser.id,
    );
  }

  @Post('test')
  @Header('Cache-Control', 'no-store')
  testAnswer(@Body() input: TestAssistantDto) {
    return this.chatbot.answer(input, input.answerStyle);
  }

  @Get('feedback')
  @Header('Cache-Control', 'no-store')
  getFeedback() {
    return this.management.getFeedbackCounts();
  }
}

@Controller('api/chatbot/feedback')
@UseGuards(AuthenticatedUserGuard)
export class AssistantFeedbackController {
  constructor(private readonly management: AssistantManagementService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  submit(@Body() input: SubmitAssistantFeedbackDto, @Req() request: AuthenticatedUserRequest) {
    return this.management.submitFeedback(request.authenticatedUser.id, input);
  }
}
