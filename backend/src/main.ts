import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AuthModule } from './auth/auth.module.js';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());

  app.enableCors({
    origin: 'http://localhost:5173',
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // bo cac truong khong co trong DTO
      forbidNonWhitelisted: true, // Co truong la thi tra 400 thay vi bo qua
      transform: true, // tu chuyen body/query thanh instance DTO
    }),

  );

  const swaggerConfig = new DocumentBuilder()
  .setTitle('Booking Room API')
  .setDescription('Tài liệu API xác thực của Booking Room')
  .setVersion('1.0')
  .addCookieAuth('access_token')
  .build();

const documentFactory = () =>
  SwaggerModule.createDocument(app, swaggerConfig, {
    include: [AuthModule],
  });

SwaggerModule.setup('docs', app, documentFactory, {
  swaggerOptions: {
    withCredentials: true,
  },
});
 await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
