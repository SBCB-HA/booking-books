import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';

import { AppModule } from './app.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { RoomBlocksModule } from './room-blocks/room-blocks.module.js';
import { BookingsModule } from './bookings/bookings.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(cookieParser());

  const corsOrigins = process.env.CORS_ORIGINS
    ?.split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

  if (!corsOrigins?.length) {
    throw new Error('Thiếu cấu hình CORS_ORIGINS');
  }

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Booking Room API')
    .setDescription('Tài liệu API hệ thống đặt phòng')
    .setVersion('1.0')
    .addCookieAuth('access_token')
    .build();

  const documentFactory = () =>
    SwaggerModule.createDocument(app, swaggerConfig, {
      include: [
        AuthModule,
        ProvidersModule,
        RoomsModule,
        RoomBlocksModule,
        BookingsModule,
      ],
    });

  SwaggerModule.setup('docs', app, documentFactory, {
    swaggerOptions: {
      withCredentials: true,
    },
  });

  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();
