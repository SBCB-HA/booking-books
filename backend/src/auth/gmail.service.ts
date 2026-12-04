import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface MailOptions {
  to: string;
  subject: string;
  text: string;
}

@Injectable()
export class GmailService {
  constructor(private readonly config: ConfigService) {}

  private async getAccessToken(): Promise<string> {
    const response = await fetch(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: this.config.getOrThrow<string>('GMAIL_CLIENT_ID'),
          client_secret: this.config.getOrThrow<string>('GMAIL_CLIENT_SECRET'),
          refresh_token: this.config.getOrThrow<string>('GMAIL_REFRESH_TOKEN'),
          grant_type: 'refresh_token',
        }),
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!response.ok) {
      throw new Error(`Google OAuth failed: ${response.status}`);
    }

    const data = (await response.json()) as {
      access_token?: string;
    };

    if (!data.access_token) {
      throw new Error('Google Access Token not found');
    }

    return data.access_token;
  }

  async send(options: MailOptions): Promise<void> {
    const accessToken = await this.getAccessToken();

    const sender = this.config.getOrThrow<string>('GMAIL_USER');

    if (/[\r\n]/.test(sender + options.to)) {
      throw new Error('Invalid email header');
    }

    const subject = Buffer.from(
      options.subject,
      'utf8',
    ).toString('base64');

    const body = Buffer.from(
      options.text,
      'utf8',
    ).toString('base64');

    const message = [
      `From: RoomLy <${sender}>`,
      `To: ${options.to}`,
      `Subject: =?UTF-8?B?${subject}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      body.match(/.{1,76}/g)?.join('\r\n') ?? '',
    ].join('\r\n');

    const raw = Buffer.from(message).toString('base64url');

    const response = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(15000),
      },
    );

    if (!response.ok) {
      throw new Error(`Gmail API failed: ${response.status}`);
    }
  }
}