import * as GameConstants from '../GameConstants';
import GameHelper from '../GameHelper';
import * as PokemonHelper from '../pokemons/PokemonHelper';
import { pokemonMap } from '../pokemons/PokemonList';
import PokemonType from '../enums/PokemonType';
import { createLogContent } from '../logbook/helpers';
import { LogBookTypes } from '../logbook/LogBookTypes';
import { MultiplierDecreaser } from '../items/types';
import Routes from '../routes/Routes';
import OakItemType from '../enums/OakItemType';
import Rand from '../utilities/Rand';
import Amount from '../wallet/Amount';
import Notifier from '../notifications/Notifier';
import NotificationConstants from '../notifications/NotificationConstants';
import type BattlePokemon from './BattlePokemon';
import type { Observable as KnockoutObservable, PureComputed } from 'knockout';

/**
 * Handles all logic related to battling
 */
export default class Battle {
    static enemyPokemon: KnockoutObservable<BattlePokemon | null> = ko.observable(null);

    static counter = 0;
    static catching: KnockoutObservable<boolean> = ko.observable(false);
    static catchRateActual: KnockoutObservable<number | null> = ko.observable(0);
    static pokeball: KnockoutObservable<GameConstants.Pokeball> = ko.observable(GameConstants.Pokeball.Pokeball);
    static lastPokemonAttack = Date.now();
    static lastClickAttack = Date.now();
    static route;

    /**
     * Probably not needed right now, but might be if we add more logic to a gameTick.
     */
    public static tick() {
        this.counter = 0;
        this.pokemonAttack();
    }

    /**
     * Attacks with Pokémon and checks if the enemy is defeated.
     */
    public static pokemonAttack() {
        if (!this.enemyPokemon()?.isAlive()) {
            return;
        }
        this.enemyPokemon().damage(App.game.party.calculatePokemonAttack(this.enemyPokemon().type1, this.enemyPokemon().type2));
        if (!this.enemyPokemon().isAlive()) {
            this.defeatPokemon();
        }
    }

    /**
     * Attacks with clicks and checks if the enemy is defeated.
     */
    public static clickAttack() {
        // click attacks disabled and we already beat the starter
        if (App.game.challenges.list.disableClickAttack.active() && player.regionStarters[GameConstants.Region.kanto]() != GameConstants.Starter.None) {
            return;
        }
        // TODO: figure out a better way of handling this
        // Limit click attack speed, Only allow 1 attack per 50ms (20 per second)
        const now = Date.now();
        if (this.lastClickAttack > now - 50) {
            return;
        }
        this.lastClickAttack = now;
        if (!this.enemyPokemon()?.isAlive()) {
            return;
        }
        GameHelper.incrementObservable(App.game.statistics.clickAttacks);
        this.enemyPokemon().damage(App.game.party.calculateClickAttack(true));
        if (!this.enemyPokemon().isAlive()) {
            this.defeatPokemon();
        }
    }

    /**
     * Award the player with money and exp, and throw a Pokéball if applicable
     */
    public static defeatPokemon() {
        const enemyPokemon = this.enemyPokemon();
        Battle.route = player.route;
        const region = player.region;
        const catchRoute = player.route; // Has to be set, the Battle.route is "zeroed" on region change
        enemyPokemon.defeat();

        GameHelper.incrementObservable(App.game.statistics.routeKills[player.region][Battle.route]);

        App.game.breeding.progressEggsBattle(Battle.route, player.region);
        const isShiny: boolean = enemyPokemon.shiny;
        const isShadow: boolean = enemyPokemon.shadow == GameConstants.ShadowStatus.Shadow;
        const pokeBall: GameConstants.Pokeball = App.game.pokeballs.calculatePokeballToUse(enemyPokemon.id, isShiny, isShadow, enemyPokemon.encounterType, enemyPokemon.alphaSize);

        if (pokeBall !== GameConstants.Pokeball.None) {
            this.prepareCatch(enemyPokemon, pokeBall);
            setTimeout(
                () => {
                    this.attemptCatch(enemyPokemon, catchRoute, region);
                    if (Battle.route != 0) {
                        this.generateNewEnemy();
                    }
                },
                App.game.pokeballs.calculateCatchTime(pokeBall),
            )
            ;

        } else {
            this.generateNewEnemy();
        }
        this.gainItem();
        player.lowerItemMultipliers(MultiplierDecreaser.Battle);
    }

    /**
     * Generate a new enemy based on the current route and region.
     * Reset the counter.
     */
    public static generateNewEnemy() {
        this.counter = 0;
        this.enemyPokemon(PokemonFactory.generateWildPokemon(player.route, player.region, player.subregionObject()));
        const enemyPokemon = this.enemyPokemon();
        PokemonHelper.incrementPokemonStatistics(enemyPokemon.id, GameConstants.PokemonStatisticsType.Encountered, enemyPokemon.shiny, enemyPokemon.gender, enemyPokemon.shadow);
        // Shiny
        if (enemyPokemon.shiny) {
            App.game.logbook.newLog(
                LogBookTypes.SHINY,
                App.game.party.alreadyCaughtPokemon(enemyPokemon.id, true)
                    ? createLogContent.encounterShinyDupe({
                        location: Routes.getRoute(player.region, player.route).routeName,
                        pokemon: enemyPokemon.name,
                    })
                    : createLogContent.encounterShiny({
                        location: Routes.getRoute(player.region, player.route).routeName,
                        pokemon: enemyPokemon.name,
                    }),
            );
        } else if (!App.game.party.alreadyCaughtPokemon(enemyPokemon.id) && enemyPokemon.health()) {
            App.game.logbook.newLog(
                LogBookTypes.NEW,
                createLogContent.encounterWild({
                    location: Routes.getRoute(player.region, player.route).routeName,
                    pokemon: enemyPokemon.name,
                }),
            );
        }
    }

    protected static calculateActualCatchRate(enemyPokemon: BattlePokemon, pokeBall: GameConstants.Pokeball) {
        const pokeballBonus = App.game.pokeballs.getCatchBonus(pokeBall);
        const oakBonus = App.game.oakItems.calculateBonus(OakItemType.Magic_Ball);
        const totalChance = GameConstants.clipNumber(enemyPokemon.catchRate + pokeballBonus + oakBonus, 0, 100);
        return totalChance;
    }

    protected static prepareCatch(enemyPokemon: BattlePokemon, pokeBall: GameConstants.Pokeball) {
        this.pokeball(pokeBall);
        this.catching(true);
        this.catchRateActual(this.calculateActualCatchRate(enemyPokemon, pokeBall));
        App.game.pokeballs.usePokeball(pokeBall);
    }

    protected static attemptCatch(enemyPokemon: BattlePokemon, route: number, region: GameConstants.Region) {
        if (enemyPokemon == null) {
            this.catching(false);
            return;
        }
        if (Rand.chance(this.catchRateActual() / 100)) { // Caught
            this.catchPokemon(enemyPokemon, route, region);
        } else if (enemyPokemon.shiny) { // Failed to catch, Shiny
            App.game.logbook.newLog(
                LogBookTypes.ESCAPED,
                App.game.party.alreadyCaughtPokemon(enemyPokemon.id, true)
                    ? createLogContent.escapedShinyDupe({ pokemon: enemyPokemon.name })
                    : createLogContent.escapedShiny({ pokemon: enemyPokemon.name }),
            );
        } else if (!App.game.party.alreadyCaughtPokemon(enemyPokemon.id)) { // Failed to catch, Uncaught
            App.game.logbook.newLog(
                LogBookTypes.ESCAPED,
                createLogContent.escapedWild({ pokemon: enemyPokemon.name }),
            );
        }
        this.catching(false);
        this.catchRateActual(null);
    }

    public static catchPokemon(enemyPokemon: BattlePokemon, route: number, region: GameConstants.Region) {
        this.gainTokens(route, region);
        App.game.oakItems.use(OakItemType.Magic_Ball);
        App.game.party.gainPokemonById(enemyPokemon.id, enemyPokemon.shiny, undefined, enemyPokemon.gender, enemyPokemon.shadow);
        const partyPokemon = App.game.party.getPokemon(enemyPokemon.id);
        const epBonus = App.game.pokeballs.getEPBonus(this.pokeball());
        const alphaEpBonus = enemyPokemon.alphaSize ? GameConstants.ALPHA_EP_MODIFIER : 1;
        partyPokemon.effortPoints += App.game.party.calculateEffortPoints(partyPokemon, enemyPokemon.shiny, enemyPokemon.shadow, enemyPokemon.ep * epBonus * alphaEpBonus);
        if (enemyPokemon.alphaSize) {
            const text = `You captured an Alpha ${enemyPokemon.displayName} (${enemyPokemon.alphaSize}% size)!`;
            App.game.logbook.newLog(LogBookTypes.ALPHA, createLogContent.notTranslated({ text }));
            const record = App.game.statistics.alphaPokemonSize[enemyPokemon.id];
            if (enemyPokemon.alphaSize > record()) {
                record(enemyPokemon.alphaSize);
                Notifier.notify({
                    message: `New Alpha record for ${enemyPokemon.displayName}: ${enemyPokemon.alphaSize}%!`,
                    type: NotificationConstants.NotificationOption.success,
                });
            }
            GameHelper.incrementObservable(App.game.statistics.totalAlphaPokemonCaptured);
            GameHelper.incrementObservable(App.game.statistics.alphaPokemonCaptured[enemyPokemon.id]);
        }
    }

    public static gainTokens(route: number, region: GameConstants.Region, pokeball = this.pokeball()): Amount {
        let currencyKinds = [GameConstants.Currency.dungeonToken];
        if (pokeball === GameConstants.Pokeball.Luxuryball) {
            //currencyKinds = [
            //  GameConstants.Currency.dungeonToken,
            //  GameConstants.Currency.money,
            //  GameConstants.Currency.questPoint,
            //  GameConstants.Currency.diamond,
            //  GameConstants.Currency.farmPoint,
            //  GameConstants.Currency.battlePoint,
            //  GameConstants.Currency.contestToken,
            //];
            currencyKinds = [
                GameConstants.Currency.dungeonToken,
                GameConstants.Currency.money,
                GameConstants.Currency.questPoint,
                GameConstants.Currency.diamond,
                GameConstants.Currency.farmPoint,
                GameConstants.Currency.battlePoint,
            ];
        }
        const currencyUnits = PokemonFactory.routeDungeonTokens(route, region)
                                / GameConstants.LuxuryBallCurrencyRate[GameConstants.Currency.dungeonToken];
        const chosenCurrency = currencyKinds[Math.floor(Math.random() * currencyKinds.length)];
        return App.game.wallet.addAmount(new Amount(Math.ceil(currencyUnits * GameConstants.LuxuryBallCurrencyRate[chosenCurrency]), chosenCurrency), false);
    }

    static gainItem() {
        const p = MapHelper.normalizeRoute(Battle.route, player.region) / 1600 + 0.009375;

        if (Rand.chance(p)) {
            App.game.farming.gainRandomBerry();
        }
    }

    // eslint-disable-next-line @typescript-eslint/member-ordering
    public static pokemonAttackTooltip: PureComputed<string> = ko.pureComputed(() => {
        if (Battle.enemyPokemon()) {
            const pokemonAttack = App.game.party.calculatePokemonAttack(Battle.enemyPokemon().type1, Battle.enemyPokemon().type2);
            return `${pokemonAttack.toLocaleString('en-US')} against ${pokemonMap[Battle.enemyPokemon().name].type.map(t => PokemonType[t]).join('&nbsp;/&nbsp;')}`;
        } else {
            return '';
        }
    }).extend({ rateLimit: 1000 });

}
