import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Food } from '../food/food.entity';
import { NotificationService } from '../notifications/notification.service';
import { RecipeService } from '../recipes/recipe.service';
import { GetDateKey } from '../utils';
import { AlexaAuthGuard } from './alexa-auth.guard';
import { AlexaController } from './alexa.controller';
import { AlertIngredient } from './entities/alert_ingredient.entity';
import { MealPlan } from './entities/meal_plan.entity';
import { MealType, PlanItem } from './entities/plan_item.entity';
import { MealPlanService } from './meal_plan.service';

describe('GET /alexa/dinner', () => {
    let app: INestApplication;
    let service: MealPlanService;
    const planItemRepo = { findOneBy: jest.fn() };
    const config = { get: jest.fn().mockReturnValue('test-key') };

    beforeAll(async () => {
        const module = await Test.createTestingModule({
            controllers: [AlexaController],
            providers: [
                MealPlanService,
                AlexaAuthGuard,
                { provide: ConfigService, useValue: config },
                { provide: getRepositoryToken(PlanItem), useValue: planItemRepo },
                { provide: getRepositoryToken(MealPlan), useValue: {} },
                { provide: getRepositoryToken(Food), useValue: {} },
                { provide: getRepositoryToken(AlertIngredient), useValue: {} },
                { provide: NotificationService, useValue: {} },
                { provide: RecipeService, useValue: {} },
            ],
        }).compile();
        service = module.get(MealPlanService);
        app = module.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(() => {
        planItemRepo.findOneBy.mockReset();
        config.get.mockReturnValue('test-key');
    });

    it('returns today’s planned dinner using the existing lookup', async () => {
        planItemRepo.findOneBy.mockResolvedValue({ food: { name: 'Chicken fajitas' } });
        const date = GetDateKey(new Date());
        await request(app.getHttpServer())
            .get('/alexa/dinner')
            .set('Authorization', 'Bearer test-key')
            .expect(200)
            .expect({ meal: 'Chicken fajitas' });
        expect(planItemRepo.findOneBy).toHaveBeenCalledWith({ date, type: MealType.DINNER });
    });

    it('returns an unplanned response when no dinner exists', async () => {
        planItemRepo.findOneBy.mockResolvedValue(null);
        await request(app.getHttpServer())
            .get('/alexa/dinner')
            .set('Authorization', 'Bearer test-key')
            .expect(200)
            .expect({ meal: '' });
    });

    it('rejects invalid or missing credentials without querying the plan', async () => {
        await request(app.getHttpServer()).get('/alexa/dinner').expect(401);
        await request(app.getHttpServer()).get('/alexa/dinner')
            .set('Authorization', 'Bearer wrong-key').expect(401);
        await request(app.getHttpServer()).get('/alexa/dinner')
            .set('Authorization', 'Basic test-key').expect(401);
        expect(planItemRepo.findOneBy).not.toHaveBeenCalled();
    });

    it('fails closed when the API key is not configured', async () => {
        config.get.mockReturnValue(undefined);
        await request(app.getHttpServer()).get('/alexa/dinner')
            .set('Authorization', 'Bearer test-key').expect(401);
        expect(planItemRepo.findOneBy).not.toHaveBeenCalled();
    });

    it('keeps the existing dinner lookup local-date based and null for a note without food', async () => {
        jest.useFakeTimers().setSystemTime(new Date(2026, 11, 8, 23, 30));
        try {
            planItemRepo.findOneBy.mockResolvedValue({ food: null });
            await expect(service.GetTodaysDinner()).resolves.toBeNull();
            expect(planItemRepo.findOneBy).toHaveBeenCalledWith({ date: '2026-12-08', type: MealType.DINNER });
        } finally {
            jest.useRealTimers();
        }
    });
});
