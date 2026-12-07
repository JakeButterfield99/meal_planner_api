import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Cron, CronExpression } from '@nestjs/schedule';

import { NotificationService } from "src/notifications/notification.service";

import { MealPlan } from "./entities/meal_plan.entity";
import { PlanItem } from "./entities/plan_item.entity";
import { AddPlanNoteDto, PlanItemDto } from "./dto/plan_item.dto";
import { Food } from "src/food/food.entity";
import { AlertIngredient } from "./entities/alert_ingredient.entity";
import { AlertIngredientDto } from "./dto/alert_ingredient.dto";
import { GetDateKey, ParseIngredientName } from "src/utils";
import { RecipeService } from "src/recipes/recipe.service";

@Injectable()
export class MealPlanService {
    private readonly logger = new Logger(MealPlanService.name);

    constructor(
        @InjectRepository(MealPlan)
        private readonly mealPlanRepo: Repository<MealPlan>,

        @InjectRepository(PlanItem)
        private readonly planItemRepo: Repository<PlanItem>,

        @InjectRepository(Food)
        private readonly foodRepo: Repository<Food>,

        @InjectRepository(AlertIngredient)
        private readonly alertIngredientRepo: Repository<AlertIngredient>,

        private notificationService: NotificationService,
        private recipeService: RecipeService,
    ) { }

    async GetPlanById(id: number): Promise<MealPlan> {
        const plan = await this.mealPlanRepo.findOneBy({ id });
        if (!plan) throw new NotFoundException('Meal plan not found');
        return plan;
    }

    async GetMealPlan(monday: string): Promise<MealPlan> {
        const plan = await this.mealPlanRepo.findOneBy({ monday });

        if (!plan) {
            const new_plan = this.mealPlanRepo.create({
                monday: monday,
            })
            return this.mealPlanRepo.save(new_plan);
        }

        return plan;
    }

    async SavePlanItem(dto: PlanItemDto): Promise<PlanItem> {
        const food = await this.foodRepo.findOneBy({ id: dto.foodId });
        if (!food) throw new NotFoundException('Food not found');

        const mealPlan = await this.mealPlanRepo.findOneBy({ id: dto.planId });
        if (!mealPlan) throw new NotFoundException('Meal plan not found');

        const planItem = this.planItemRepo.create({
            date: dto.date,
            assigned: dto.assigned,
            type: dto.type,
            food,
            mealPlan,
            notes: dto.notes
        });

        const savedPlanItem = await this.planItemRepo.save(planItem);

        // Update the food's lastAddedTime
        food.lastAddedTime = new Date();

        // Auto-tag food with plan type if not already tagged
        if (dto.type !== undefined && dto.type !== null) {
            if (!food.tags) {
                food.tags = [];
            }
            if (!food.tags.includes(dto.type)) {
                food.tags.push(dto.type);
            }
        }

        await this.foodRepo.save(food);

        return savedPlanItem;
    }

    async UpdatePlanItem(id: number, dto: PlanItemDto) {
        const planItem = await this.planItemRepo.findOneBy({ id });
        if (!planItem) throw new NotFoundException('Plan item not found');
        Object.assign(planItem, dto);
        return this.planItemRepo.save(planItem);
    }

    async DeletePlanItem(id: number): Promise<void> {
        const planItem = await this.planItemRepo.findOneBy({ id });
        if (!planItem) throw new NotFoundException('Plan item not found');

        // Delete the plan item
        const result = await this.planItemRepo.delete(id);
        if (result.affected === 0)
            throw new NotFoundException(`Plan Item with ID ${id} not found`);
    }

    async AddPlanNote(dto: AddPlanNoteDto): Promise<PlanItem> {
        const mealPlan = await this.mealPlanRepo.findOneBy({ id: dto.planId });
        if (!mealPlan) throw new NotFoundException('Meal plan not found');

        const planItem = this.planItemRepo.create({
            date: dto.date,
            mealPlan,
            notes: dto.notes
        });

        return await this.planItemRepo.save(planItem);
    }

    async GetAlertIngredients(): Promise<AlertIngredient[]> {
        return this.alertIngredientRepo.find();
    }

    async AddAlertIngredient(dto: AlertIngredientDto): Promise<AlertIngredient[]> {
        const alert_ing = this.alertIngredientRepo.create({
            item: dto.item
        });
        await this.alertIngredientRepo.save(alert_ing);
        return this.GetAlertIngredients();
    }

    async RemoveAlertIngredient(id: number): Promise<AlertIngredient[]> {
        const alertIng = this.alertIngredientRepo.findOneBy({ id });
        if (!alertIng) throw new NotFoundException('Plan item not found');

        // Delete the plan item
        const result = await this.alertIngredientRepo.delete(id);
        if (result.affected === 0)
            throw new NotFoundException(`Plan Item with ID ${id} not found`);

        return this.GetAlertIngredients();
    }

    async GetTodaysDinner(): Promise<string | null> {
        const today = GetDateKey(new Date());
        const dinnerItem = await this.planItemRepo.findOneBy({
            date: today,
            type: 2  // MealType.DINNER = 2
        });

        if (!dinnerItem || !dinnerItem.food) {
            return null;
        }

        return dinnerItem.food.name;
    }

    async NotifyMealPlan() {
        this.logger.debug('Running scheduled task at 8PM');

        // Get tomorrows date key
        const date = new Date();
        date.setDate(date.getDate() + 1);
        const date_str = GetDateKey(date);

        // Check if there is a plan entry for tomorrow
        const planItems = await this.planItemRepo.findBy({ date: date_str });
        if (!planItems || planItems.length === 0)
            return;

        const alertIngredients = await this.GetAlertIngredients();

        const items: PlanItem[] = [];
        const ingredients: string[] = [];
        const notes: string[] = [];

        for (const item of planItems) {
            // Check for notes
            if (!item.food) {
                if (item.notes)
                    notes.push(item.notes);
                continue;
            };

            // Add Item to list
            items.push(item);

            // No recipes
            if (!item.food.recipes) continue;

            // Loop through each recipes and pull ingredients
            for (const recipe of item.food.recipes) {
                const recipeContents = await this.recipeService.getRecipe(recipe.id);
                if (!recipeContents || !recipeContents.ingredients)
                    continue;

                for (const ingredient of recipeContents.ingredients) {
                    const should_alert = alertIngredients.find(val => val.item === ingredient.text);
                    if (should_alert) {
                        ingredients.push(ingredient.text);
                    }
                }
            }
        }

        this.notificationService.NotifyMealPlan(date, items, ingredients, notes);
    }
}