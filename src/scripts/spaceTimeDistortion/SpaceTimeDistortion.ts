/// <reference path="SpaceTimeDistortionGenerator.ts" />

class SpaceTimeDistortion implements Saveable {
    public saveKey = 'spaceTimeDistortion';
    public defaults: Record<string, any>;

    public active = ko.observable<GeneratedDistortion>(null);
    public timeRemaining = ko.observable(0);
    public totalGenerated = 0;
    private unlocked = ko.pureComputed(() => QuestLineHelper.isQuestLineCompleted('The Origin of Sinnoh'));
    private nextSpawn = 0;
    private midnight = 0;

    public get routeName(): string {
        return this.active() ? Routes.getName(this.active().route, GameConstants.Region.hisui) : '';
    }

    private get atDistortion(): boolean {
        // Moving to a route leaves player.town set to the last town visited.
        return !player.route && player.town === TownList['Space-Time Distortion'];
    }

    private get inDistortionRun(): boolean {
        return this.atDistortion && App.game.gameState === GameConstants.GameState.dungeon;
    }

    public initialize(): void {
        this.unlocked.subscribe(unlocked => {
            if (unlocked) {
                this.checkSpawn(new Date());
            }
        });
        this.checkSpawn(new Date());
    }

    public tick(): void {
        if (this.nextSpawn && Date.now() >= this.nextSpawn) {
            this.checkSpawn(new Date());
        }
        if (this.active() && this.atDistortion) {
            this.timeRemaining(this.timeRemaining() - GameConstants.TICK_TIME);
            if (this.timeRemaining() <= 0) {
                this.close();
            }
        }
    }

    public checkSpawn(now: Date): void {
        if (!this.unlocked()) {
            return;
        }

        if (this.active() && now.getTime() >= this.midnight) {
            this.close();
        }
        // Keep the current encounter pool and block guide restarts until the run ends.
        if (now.getTime() < this.nextSpawn || (!this.active() && this.inDistortionRun)) {
            return;
        }

        // Skip missed intervals. Only a distortion that actually opens advances the forecast.
        const interval = GameConstants.SPACE_TIME_DISTORTION_INTERVAL_HOURS;
        this.nextSpawn = new Date(now).setHours(now.getHours() - now.getHours() % interval + interval, 0, 0, 0);
        if (this.active()) {
            return;
        }

        this.midnight = new Date(now).setHours(24, 0, 0, 0);
        this.timeRemaining(GameConstants.HOUR);
        this.open(SpaceTimeDistortionGenerator.generate(player.trainerId, this.totalGenerated));
        this.totalGenerated++;
        Notifier.notify({
            title: 'Space-Time Distortion',
            message: `A space-time distortion has formed at ${this.routeName} in Hisui!`,
            type: NotificationConstants.NotificationOption.info,
            setting: NotificationConstants.NotificationSetting.General.space_time_distortion,
            timeout: 3e4,
        });
    }

    private open(distortion: GeneratedDistortion): void {
        const dungeon = dungeonList['Space-Time Distortion'];
        const { route, enemies, bosses } = distortion;
        dungeon.difficultyRoute = route;
        const routeHealth = PokemonFactory.routeHealth(route, GameConstants.Region.hisui);
        dungeon.baseHealth = routeHealth * 2;
        dungeon.baseTokenCost = Math.round(PokemonFactory.routeDungeonTokens(route, GameConstants.Region.hisui)) * 400;
        dungeon.enemyList = enemies;
        const level = PokemonFactory.routeLevel(route, GameConstants.Region.hisui);
        dungeon.bossList = bosses.map(name => new DungeonBossPokemon(name, routeHealth * 5, level));
        this.active(distortion);
    }

    public async dismiss(): Promise<void> {
        const distortion = this.active();
        if (!distortion) {
            return;
        }
        const confirmed = await Notifier.confirm({
            title: 'Space-Time Distortion',
            message: 'Dismiss this space-time distortion? A new one can form at the next four-hour interval.',
            type: NotificationConstants.NotificationOption.warning,
            confirm: 'Dismiss',
            timeout: GameConstants.MINUTE,
        });
        if (confirmed && this.active() === distortion) {
            this.close();
        }
    }

    private close(): void {
        const route = this.active().route;
        this.active(null);
        this.timeRemaining(0);

        if (this.inDistortionRun) {
            return;
        }

        if (this.atDistortion) {
            if (MapHelper.accessToRoute(route, GameConstants.Region.hisui)) {
                MapHelper.moveToRoute(route, GameConstants.Region.hisui);
            } else {
                MapHelper.moveToTown('Jubilife Village');
            }
        }
        const dungeon = dungeonList['Space-Time Distortion'];
        dungeon.enemyList = [];
        dungeon.bossList = [];
    }

    public toJSON(): Record<string, any> {
        return {
            totalGenerated: this.totalGenerated,
            nextSpawn: this.nextSpawn,
            midnight: this.midnight,
            active: this.active(),
            timeRemaining: this.timeRemaining(),
        };
    }

    public fromJSON(json: Record<string, any>): void {
        this.totalGenerated = json.totalGenerated ?? 0;
        this.nextSpawn = json.nextSpawn ?? 0;
        this.midnight = json.midnight ?? 0;
        this.timeRemaining(json.timeRemaining ?? 0);
        if (json.active) {
            this.open(json.active);
        }
    }
}
