import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: 'http://localhost:4200', // URL de tu Angular
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    // credentials: true, // solo si usas cookies
  });

  // Documentación de la API (Swagger / OpenAPI): http://localhost:3000/docs
  const configuracion = new DocumentBuilder()
    .setTitle('Arréglalo Ya API')
    .setDescription(
      'API REST de Arréglalo Ya. Casi todas las rutas exigen un token JWT: inicia sesión con ' +
      'POST /auth/login, copia el accessToken y pulsa Authorize. Algunas operaciones dependen del ' +
      'rol activo (cliente, trabajador o administrador); cámbialo con PATCH /auth/active-role.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, configuracion), {
    swaggerOptions: { persistAuthorization: true },
  });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
