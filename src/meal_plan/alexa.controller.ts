import { Controller, Get, UseGuards } from '@nestjs/common';
import { GetDateKey } from '../utils';
import { AlexaAuthGuard } from './alexa-auth.guard';
import { MealPlanService } from './meal_plan.service';

@Controller('alexa')
@UseGuards(AlexaAuthGuard)
export class AlexaController {
    constructor(private readonly mealPlanService: MealPlanService) { }

    @Get('dinner')
    async getDinner() {
        const date = GetDateKey(new Date());
        const meal = await this.mealPlanService.GetTodaysDinner(date);
        return {
            meal: meal ?? ''
        };
    }
}
