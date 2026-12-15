///<reference path="../../declarations/globals.d.ts"/>

class PokemonFactory {

    /**
     * Generate a wild pokemon based on route, region and the dataList.
     * @param route route that the player is on.
     * @param region region that the player is in.
     * @returns {any}
     */
    public static generateWildPokemon(route: number, region: GameConstants.Region, subRegion: SubRegion): BattlePokemon {
        if (!MapHelper.validRoute(route, region)) {
            return new BattlePokemon('MissingNo.', 0, PokemonType.None, PokemonType.None, 0, 0, 0, 0, new Amount(0, GameConstants.Currency.money), false, 0, GameConstants.BattlePokemonGender.NoGender, GameConstants.ShadowStatus.None, EncounterType.route);
        }
        let name: PokemonNameType;

        const roaming = PokemonFactory.generateRoamingEncounter(route, region);
        if (roaming) {
            name = roaming;
        } else {
            name = Rand.fromWeightedArray(RouteHelper.getAvailablePokemonList(route, region), RouteHelper.getAvailablePokemonWeightList(route, region));
        }
        const basePokemon = PokemonHelper.getPokemonByName(name);
        const id = basePokemon.id;
        const routeAvgHp = (region, route) => {
            const poke = [...new Set(Object.values(Routes.getRoute(region, route).pokemon).flat().map(p => p.pokemon ?? p).flat())];
            const total = poke.map(p => pokemonMap[p].base.hitpoints).reduce((s, a) => s + a, 0);
            return total / poke.length;
        };

        // TODO this monster formula needs to be improved. Preferably with graphs :D
        // Health has a +/- 10% variable based on base health stat compared to the average of the route
        const maxHealth: number = Math.round(PokemonFactory.routeHealth(route, region) * (0.9 + (basePokemon.hitpoints / routeAvgHp(region, route)) / 10));
        const catchRate: number = this.catchRateHelper(basePokemon.catchRate);
        const exp: number = basePokemon.exp;
        const level: number = this.routeLevel(route, region);
        const money: number = this.routeMoney(route,region);
        const shiny: boolean = this.generateShiny(GameConstants.SHINY_CHANCE_BATTLE);
        const heldItem: BagItem = this.generateHeldItem(basePokemon.heldItem, GameConstants.ROUTE_HELD_ITEM_MODIFIER, shiny);
        const gender = this.generateGender(basePokemon.gender.femaleRatio, basePokemon.gender.type);
        const encounterType = roaming ? EncounterType.roamer : EncounterType.route;
        const alphaSize = this.generateAlphaSize(region, encounterType);

        if (shiny) {
            Notifier.notify({
                message: `✨ You encountered a shiny ${PokemonHelper.displayName(name)}! ✨`,
                pokemonImage: PokemonHelper.getImage(id, shiny, basePokemon.gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_shiny,
            });
        }
        if (roaming) {
            Notifier.notify({
                message: `You encountered a roaming ${name}!`,
                pokemonImage: PokemonHelper.getImage(id, shiny, basePokemon.gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.roaming,
                setting: NotificationConstants.NotificationSetting.General.encountered_roaming,
            });
            App.game.logbook.newLog(
                LogBookTypes.ROAMER,
                (shiny
                    ? App.game.party.alreadyCaughtPokemon(id, true)
                        ? createLogContent.roamerShinyDupe
                        : createLogContent.roamerShiny
                    : createLogContent.roamer
                )({
                    location: Routes.getRoute(player.region, player.route).routeName,
                    pokemon: name,
                })
            );
        }
        if (alphaSize > 0) {
            GameHelper.incrementObservable(App.game.statistics.alphaPokemonEncountered[id]);
            const message = `You encountered an Alpha ${PokemonHelper.displayName(name)} (${alphaSize}% size)!`;
            Notifier.notify({
                message,
                pokemonImage: PokemonHelper.getImage(id, shiny, gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_alpha,
            });
            App.game.logbook.newLog(LogBookTypes.ALPHA, createLogContent.notTranslated({ text: message }));
        }
        const ep = GameConstants.BASE_EP_YIELD * (roaming ? GameConstants.ROAMER_EP_MODIFIER : 1);
        return new BattlePokemon(name, id, basePokemon.type1, basePokemon.type2, maxHealth, level, catchRate, exp, new Amount(money, GameConstants.Currency.money), shiny, 1, gender, GameConstants.ShadowStatus.None, encounterType, heldItem, ep, undefined, undefined, undefined, alphaSize);
    }

    public static routeLevel(route: number, region: GameConstants.Region): number {
        return Math.floor(20 * Math.pow(MapHelper.normalizeRoute(route, region),(1 / 2.25)));
    }

    public static routeHealth(route: number, region: GameConstants.Region): number {
        const regionRoute = Routes.regionRoutes.find((routeData) => routeData.region === region && routeData.number === route);
        if (regionRoute?.routeHealth) {
            return regionRoute.routeHealth;
        }
        route = MapHelper.normalizeRoute(route, region);
        const health: number = Math.max(20, Math.floor(Math.pow((100 * Math.pow(route, 2.2) / 12), 1.15) * (1 + region / 20))) || 20;
        return health;
    }

    public static routeMoney(route: number, region: GameConstants.Region, useRandomDeviation = true): number {
        route = MapHelper.normalizeRoute(route, region);
        //If it's not random, we take the mean value (truncated)
        const deviation = useRandomDeviation ? Rand.intBetween(-25, 25) : 12;
        const money: number = Math.max(10, 3 * route + 5 * Math.pow(route, 1.15) + deviation);

        return money;
    }

    public static routeDungeonTokens(route: number, region: GameConstants.Region): number {
        route = MapHelper.normalizeRoute(route, region);

        const tokens = Math.max(1, 6 * Math.pow(route * 2 / (2.8 / (1 + region / 3)), 1.08));

        return tokens;
    }

    /**
     * Calculate if a shiny has spawned.
     * @param chance Base chance, should be from GameConstants.SHINY_CHANCE.*
     * @returns {boolean}
     */
    public static generateShiny(chance: number, skipBonus = false): boolean {
        const bonus = skipBonus ? 1 : App.game.multiplier.getBonus('shiny');

        if (Rand.chance(chance / bonus)) {
            App.game.oakItems.use(OakItemType.Shiny_Charm);
            return true;
        }
        return false;
    }

    public static canEncounterAlphas(): boolean {
        return App.game.statistics.temporaryBattleDefeated[GameConstants.getTemporaryBattlesIndex('Alpha Kricketune')]() > 0;
    }

    private static generateAlphaSize(region: GameConstants.Region, encounterType: EncounterType): number {
        const bonus = GameConstants.ALPHA_ENCOUNTER_BONUSES[encounterType];
        if (region !== GameConstants.Region.hisui || !bonus || !this.canEncounterAlphas()
            || !Rand.chance(bonus.spawnWeight / GameConstants.ALPHA_CHANCE_BATTLE)) {
            return 0;
        }

        // Box–Muller normal draw shifted by the encounter's size bonus. Reroll outside the scale
        // so the tails do not collect at the minimum and maximum sizes.
        let size: number;
        do {
            const normal = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
            size = Math.round(50.5 + bonus.sizeBonus + 20 * normal);
        } while (size < 1 || size > GameConstants.ALPHA_MAX_SIZE);
        const boostedSize = Math.round(size * App.game.multiplier.getBonus('alphaSize'));
        return Math.min(GameConstants.ALPHA_MAX_SIZE, boostedSize);
    }

    public static generatePartyPokemon(id: number, shiny = false, gender = GameConstants.BattlePokemonGender.NoGender, shadow = GameConstants.ShadowStatus.None): PartyPokemon {
        const dataPokemon = PokemonHelper.getPokemonById(id);
        return new PartyPokemon(dataPokemon.id, dataPokemon.name, dataPokemon.evolutions, dataPokemon.attack, dataPokemon.eggCycles, shiny, gender, shadow);
    }

    /**
     * Generate a Gym trainer pokemon based on gymName, index and the dataList.
     * @param gymName name of the gym that the player is fighting.
     * @param index index of the Pokémon that is being generated.
     * @returns {any}
     */
    public static generateGymPokemon(gym: Gym, index: number): BattlePokemon {
        const pokemon = gym.getPokemonList()[index];
        return this.gymPokemonToBattlePokemon(pokemon);
    }

    public static generateDungeonPokemon(name: PokemonNameType, chestsOpened: number, baseHealth: number, level: number, mimic = false): BattlePokemon {
        const basePokemon = PokemonHelper.getPokemonByName(name);
        const id = basePokemon.id;
        const maxHealth: number = Math.floor(baseHealth * (1 + (chestsOpened / 5)));
        const catchRate: number = this.catchRateHelper(basePokemon.catchRate);
        const exp: number = basePokemon.exp;
        const money = 0;
        const shiny: boolean = this.generateShiny(GameConstants.SHINY_CHANCE_DUNGEON);
        const heldItem = this.generateHeldItem(basePokemon.heldItem, GameConstants.DUNGEON_HELD_ITEM_MODIFIER, shiny);
        const gender = this.generateGender(basePokemon.gender.femaleRatio, basePokemon.gender.type);
        const encounterType = mimic ? EncounterType.mimic : EncounterType.dungeon;
        const alphaSize = this.generateAlphaSize(player.region, encounterType);
        if (shiny) {
            Notifier.notify({
                message: `✨ You encountered a shiny ${PokemonHelper.displayName(name)}! ✨`,
                pokemonImage: PokemonHelper.getImage(id, shiny, basePokemon.gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_shiny,
            });
        }

        if (alphaSize > 0) {
            GameHelper.incrementObservable(App.game.statistics.alphaPokemonEncountered[id]);
            const message = `You encountered an Alpha ${PokemonHelper.displayName(name)} (${alphaSize}% size)!`;
            Notifier.notify({
                message,
                pokemonImage: PokemonHelper.getImage(id, shiny, gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_alpha,
            });
            App.game.logbook.newLog(LogBookTypes.ALPHA, createLogContent.notTranslated({ text: message }));
        }
        const ep = GameConstants.BASE_EP_YIELD * (mimic ? GameConstants.DUNGEON_BOSS_EP_MODIFIER : GameConstants.DUNGEON_EP_MODIFIER);
        return new BattlePokemon(name, id, basePokemon.type1, basePokemon.type2, maxHealth, level, catchRate, exp, new Amount(money, GameConstants.Currency.money), shiny, GameConstants.DUNGEON_GEMS, gender, GameConstants.ShadowStatus.None, encounterType, heldItem, ep, undefined, undefined, undefined, alphaSize);
    }

    public static generateDungeonTrainerPokemon(pokemon: GymPokemon, chestsOpened: number, baseHealth: number, level: number, isBoss: boolean, trainerPokemon = 1): BattlePokemon {
        const maxHealth = Math.floor(baseHealth * (1 + (chestsOpened / 5)) / (isBoss ? 1 : trainerPokemon ** 0.75));
        const ep = GameConstants.BASE_EP_YIELD * (isBoss ? GameConstants.DUNGEON_BOSS_EP_MODIFIER : GameConstants.DUNGEON_EP_MODIFIER);
        return this.gymPokemonToBattlePokemon(pokemon, EncounterType.trainer, GameConstants.SHINY_CHANCE_DUNGEON, maxHealth, level, ep, GameConstants.DUNGEON_GEMS);
    }

    public static generateDungeonBoss(bossPokemon: DungeonBossPokemon, chestsOpened: number): BattlePokemon {
        const name: PokemonNameType = bossPokemon.name;
        const basePokemon = PokemonHelper.getPokemonByName(name);
        const id = basePokemon.id;
        const maxHealth: number = Math.floor(bossPokemon.baseHealth * (1 + (chestsOpened / 5)));
        const catchRate: number = this.catchRateHelper(basePokemon.catchRate);
        const exp: number = basePokemon.exp;
        const money = 0;
        const shiny: boolean = this.generateShiny(GameConstants.SHINY_CHANCE_DUNGEON);
        const heldItem = this.generateHeldItem(basePokemon.heldItem, GameConstants.DUNGEON_BOSS_HELD_ITEM_MODIFIER, shiny);
        const gender = this.generateGender(basePokemon.gender.femaleRatio, basePokemon.gender.type);
        const alphaSize = bossPokemon.options?.alpha ? GameConstants.ALPHA_MAX_SIZE : this.generateAlphaSize(player.region, EncounterType.dungeonBoss);
        if (shiny) {
            Notifier.notify({
                message: `✨ You encountered a shiny ${PokemonHelper.displayName(name)}! ✨`,
                pokemonImage: PokemonHelper.getImage(id, shiny, basePokemon.gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_shiny,
            });
        }
        if (alphaSize > 0) {
            GameHelper.incrementObservable(App.game.statistics.alphaPokemonEncountered[id]);
            const message = `You encountered an Alpha ${PokemonHelper.displayName(name)} (${alphaSize}% size)!`;
            Notifier.notify({
                message,
                pokemonImage: PokemonHelper.getImage(id, shiny, gender, GameConstants.ShadowStatus.None),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_alpha,
            });
            App.game.logbook.newLog(LogBookTypes.ALPHA, createLogContent.notTranslated({ text: message }));
        }
        const ep = GameConstants.BASE_EP_YIELD * GameConstants.DUNGEON_BOSS_EP_MODIFIER;
        return new BattlePokemon(name, id, basePokemon.type1, basePokemon.type2, maxHealth, bossPokemon.level, catchRate, exp, new Amount(money, GameConstants.Currency.money), shiny, GameConstants.DUNGEON_BOSS_GEMS, gender, GameConstants.ShadowStatus.None, EncounterType.dungeonBoss, heldItem, ep, undefined, undefined, undefined, alphaSize);
    }

    public static generateTemporaryBattlePokemon(battle: TemporaryBattle, index: number): BattlePokemon {
        const pokemon = battle.getPokemonList()[index];
        const encounterType = battle.optionalArgs.isTrainerBattle
            ? EncounterType.trainer
            : App.game.gameState === GameConstants.GameState.dungeon
                ? EncounterType.dungeon
                : EncounterType.route;
        return this.gymPokemonToBattlePokemon(pokemon, encounterType);
    }

    private static generateRoamingEncounter(routeNum: number, region: GameConstants.Region): false | PokemonNameType {
        // Map to the route numbers
        const route = Routes.getRoute(region, routeNum);
        if (!route) {
            return false;
        }

        // Check if the dice rolls in their favor
        const encounter = Rand.chance(PokemonFactory.roamingRate(route));
        if (!encounter) {
            return false;
        }

        // There is likely to be a roamer available, so we can check this last
        const roamingPokemon = RoamingPokemonList.getSubRegionalGroupRoamers(region, RoamingPokemonList.findGroup(region, route.subRegion || 0));
        if (!roamingPokemon?.length) {
            return false;
        }

        // Double the chance of encountering a roaming Pokemon you have not yet caught
        return Rand.fromWeightedArray(roamingPokemon, roamingPokemon.map(r => App.game.party.alreadyCaughtPokemonByName(r.pokemon.name) ? 1 : 2)).pokemon.name;
    }

    private static roamingRate(curRoute: RegionRoute, max = GameConstants.ROAMING_MAX_CHANCE, min = GameConstants.ROAMING_MIN_CHANCE, skipBonus = false) : number {
        const curSubRegionGroup = RoamingPokemonList.findGroup(curRoute.region, curRoute.subRegion || 0);
        const groupSubRegions = RoamingPokemonList.getGroupSubRegions(curRoute.region, curSubRegionGroup);
        const allRoutes = Routes.getRoutesByRegion(curRoute.region).filter(r => groupSubRegions.includes(r.subRegion || 0));
        const bonus = skipBonus ? 1 : App.game.multiplier.getBonus('roaming');
        const maxRoute = allRoutes.length - 1;
        const routeInd = allRoutes.indexOf(curRoute);
        // Check if we should have increased chances on this route (3 x rate)
        const increasedChance = RoamingPokemonList.getIncreasedChanceRouteBySubRegionGroup(curRoute.region, curSubRegionGroup)()?.number == curRoute.number;
        const roamingChance = (max + ((min - max) * (maxRoute - routeInd) / (maxRoute))) / ((increasedChance && !skipBonus ? GameConstants.ROAMING_INCREASED_CHANCE : 1) * bonus);
        return roamingChance;
    }

    public static catchRateHelper(baseCatchRate: number, noVariation = false): number {
        const catchVariation = noVariation ? 0 : Rand.intBetween(-3, 3);
        const catchRateRaw = Math.floor(Math.pow(baseCatchRate, 0.75)) + catchVariation;
        return GameConstants.clipNumber(catchRateRaw, 0, 100);
    }

    private static generateHeldItem(item: BagItem, modifier: number, shiny: boolean): BagItem | null {
        if (!item || !BagHandler.displayName(item)) {
            return null;
        }

        if (!(item.requirement?.isCompleted() ?? true)) {
            return null;
        }

        if (shiny) {
            return item;
        }

        let chance = GameConstants.HELD_ITEM_CHANCE;

        // Apply drop chance by item type
        switch (item.type) {
            case ItemType.underground:
                chance = GameConstants.HELD_UNDERGROUND_ITEM_CHANCE;
                break;
            case ItemType.berry:
                if (item.id === BerryType.Snover) {
                    // Snover Berries drop at the rate the Snover mutation would occur on the players farm,
                    // going by the layout alone even when the mutation isn't unlocked yet
                    const mutationChance = App.game.farming.getMutationChance(BerryType.Snover, false);
                    if (mutationChance <= 0) {
                        return null;
                    }
                    chance = 1 / mutationChance;
                }
                break;
        }

        // Apply drop chance by item ID
        switch (item.id) {
            case 'Griseous_Orb':
                chance = GameConstants.GRISEOUS_ITEM_CHANCE;
                break;
            case 'Black_DNA':
            case 'White_DNA':
                chance = GameConstants.DNA_ITEM_CHANCE;
                break;
            case 'Solar_light':
            case 'Lunar_light':
            case 'Pure_light':
                chance = GameConstants.LIGHT_ITEM_CHANCE;
                break;
            case 'Crystallized_shadow':
                chance = GameConstants.SHADOW_ITEM_CHANCE;
                break;
            case 'Rusted_Sword':
            case 'Rusted_Shield':
                chance = GameConstants.RUST_ITEM_CHANCE;
                break;
            case 'Black_mane_hair':
            case 'White_mane_hair':
                chance = GameConstants.MANE_ITEM_CHANCE;
                break;
            case 'Magikarp_Biscuit':
                chance = GameConstants.HELD_MAGIKARP_BISCUIT;
                break;
            case 'Rare_Candy':
                chance = GameConstants.HELD_CANDY_ITEM_CHANCE;
                break;
            case 'Christmas_present':
                chance = GameConstants.CHRISTMAS_ITEM_CHANCE;
                break;
            case 'Relic_gold':
                chance = GameConstants.RELIC_GOLD_ITEM_CHANCE;
                break;
        }

        chance /= modifier;
        chance /= App.game.multiplier.getBonus('rareItemDropRate');

        if (Rand.chance(chance)) {
            return item;
        }

        return null;
    }

    // Gender functions
    /**
     * generateGender but using Pokemon ID
     */
    public static generateGenderById(id) {
        const pokemon = PokemonHelper.getPokemonById(id);
        return this.generateGender(pokemon.gender.femaleRatio, pokemon.gender.type);
    }

    /**
     * Calculate which gender has the pokemon.
     * @param chance Base chance, should be from GameConstants under Gender Ratio comment
     * @param genderType Gender type (Genderless, male only, etc.), should be from GameConstants under Gender Types comment
     * @returns GameConstants.BattlePokemonGender
     */
    public static generateGender(chance: number, genderType: GameConstants.Genders): GameConstants.BattlePokemonGender {
        let gender;
        switch (genderType) {
            case GameConstants.Genders.Genderless:
                gender = GameConstants.BattlePokemonGender.NoGender;
                break;
            case GameConstants.Genders.MaleFemale:
                if (Rand.chance(chance)) { // Female
                    gender = GameConstants.BattlePokemonGender.Female;
                } else { // Male
                    gender = GameConstants.BattlePokemonGender.Male;
                }
                break;
            default:
                console.warn('Invalid gender');
        }
        return gender;
    }

    public static generateWandererData(plot: Plot): WandererPokemon {
        const berry = plot.berryData;
        const mulch = plot.mulch;
        const availablePokemon = [];
        const weights = [];
        berry.wander.forEach((p, i) => {
            if (pokemonMap[p].nativeRegion <= player.highestRegion()) {
                availablePokemon.push(p);
                weights.push(mulch === MulchType.Gooey_Mulch && i >= Berry.baseWander.length ? 3 : 1);
            }
        });
        const pokemon = Rand.fromWeightedArray(availablePokemon, weights);
        const pokemonData = pokemonMap[pokemon];
        const shiny = PokemonFactory.generateShiny(GameConstants.SHINY_CHANCE_FARM);
        const catchChance = PokemonFactory.catchRateHelper(pokemonData.catchRate + 25, true);
        const gender = PokemonFactory.generateGenderById(pokemonData.id);
        const wanderer = new WandererPokemon(pokemon, berry.type, catchChance, gender, shiny);
        return wanderer;
    }

    public static gymPokemonToBattlePokemon(
        gymPokemon: GymPokemon,
        encounterType: EncounterType = EncounterType.trainer,
        shinyChance: number = GameConstants.SHINY_CHANCE_BATTLE,
        healthOverride?: number,
        levelOverride?: number,
        epOverride?: number,
        gemsOverride: number = GameConstants.GYM_GEMS
    ): BattlePokemon {
        const data = gymPokemon.getBaseData();

        const shiny = gymPokemon.shiny ?? this.generateShiny(shinyChance);
        const catchRate = data.catchRate ? this.catchRateHelper(data.catchRate) : 0;
        const gender = data.genderData
            ? this.generateGender(data.genderData.femaleRatio, data.genderData.type)
            : GameConstants.BattlePokemonGender.NoGender;
        const alphaSize = gymPokemon.alpha ? GameConstants.ALPHA_MAX_SIZE : 0;
        const maxHealth = healthOverride ?? gymPokemon.maxHealth;
        const level = levelOverride ?? gymPokemon.level;
        const ep = epOverride ?? 0;
        const imagePath = data.customImageName ? `${shiny ? 'shiny' : ''}custompokemon/${data.customImageName}` : undefined;

        if (shiny && !gymPokemon.shiny && encounterType === EncounterType.trainer) {
            GameHelper.incrementObservable(App.game.statistics.totalShinyTrainerPokemonSeen);
        }

        if (alphaSize > 0) {
            GameHelper.incrementObservable(App.game.statistics.alphaPokemonEncountered[data.id]);
            const message = `You encountered an Alpha ${PokemonHelper.displayName(data.displayName ?? gymPokemon.name)} (${alphaSize}% size)!`;
            Notifier.notify({
                message,
                pokemonImage: imagePath ? `assets/images/${imagePath}` : PokemonHelper.getImage(data.id, shiny, gender, gymPokemon.shadow),
                type: NotificationConstants.NotificationOption.warning,
                sound: NotificationConstants.NotificationSound.General.shiny_long,
                setting: NotificationConstants.NotificationSetting.General.encountered_alpha,
            });
            App.game.logbook.newLog(LogBookTypes.ALPHA, createLogContent.notTranslated({ text: message }));
        }
        return new BattlePokemon(
            gymPokemon.name,
            data.id,
            data.type1,
            data.type2,
            maxHealth,
            level,
            catchRate,
            data.exp,
            new Amount(0, GameConstants.Currency.money),
            shiny,
            gemsOverride,
            gender,
            gymPokemon.shadow,
            encounterType,
            undefined,
            ep,
            data.displayName,
            imagePath,
            data.incrementDefeatedStatistic,
            alphaSize
        );
    }
}

PokemonFactory satisfies TmpPokemonFactoryType;
