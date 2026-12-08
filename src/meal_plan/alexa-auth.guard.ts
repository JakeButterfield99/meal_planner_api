import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';

@Injectable()
export class AlexaAuthGuard implements CanActivate {
    private readonly logger = new Logger(AlexaAuthGuard.name);

    constructor(private readonly config: ConfigService) { }

    canActivate(context: ExecutionContext): boolean {
        const key = this.config.get<string>('ALEXA_API_KEY');
        if (!key || !key.trim()) {
            this.logger.error('ALEXA_API_KEY is not configured');
            throw new UnauthorizedException();
        }

        const request = context.switchToHttp().getRequest<Request>();
        const match = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '');
        const provided = Buffer.from(match?.[1] ?? '');
        const expected = Buffer.from(key);
        if (!match || provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
            throw new UnauthorizedException();
        }
        return true;
    }
}
