class DungeonBossPokemon {

    constructor(
        public name: PokemonNameType,
        public baseHealth: number,
        public level: number,
        public options?: EnemyOptions & { alpha?: boolean }
    ) {}

}
