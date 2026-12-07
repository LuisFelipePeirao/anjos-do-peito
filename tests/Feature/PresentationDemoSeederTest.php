<?php

use App\Models\Atendimento;
use App\Models\Beneficiaria;
use App\Models\BombaLeite;
use App\Models\CessaoBomba;
use App\Models\Distribuicao;
use App\Models\ManutencaoBomba;
use App\Models\Material;
use App\Models\User;
use App\Services\StockMovementService;
use Database\Seeders\PresentationDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('adds repeatable demonstration histories without overwriting existing beneficiaries', function () {
    $manager = User::factory()->administrador()->create();
    foreach (range(1, 4) as $index) {
        Beneficiaria::create(['nome' => 'Beneficiária '.$index, 'cpf' => str_pad((string) $index, 11, '0', STR_PAD_LEFT), 'email' => 'mae'.$index.'@example.test', 'telefone' => '47999991111', 'telefone_alternativo' => '', 'origem_cadastro' => 'busca_espontanea', 'situacao' => 'ativo']);
    }
    $original = Beneficiaria::orderBy('id')->get()->toArray();
    $this->seed(PresentationDemoSeeder::class);
    expect(Atendimento::count())->toBe(24);
    expect(Atendimento::where('situacao', 'em_atendimento')->count())->toBe(6);
    expect(BombaLeite::count())->toBe(10);
    expect(CessaoBomba::count())->toBe(8);
    expect(Distribuicao::count())->toBe(12);
    expect(ManutencaoBomba::count())->toBe(5);
    expect(Material::count())->toBe(3);
    $balances = app(StockMovementService::class)->createData('saida', null)['materialBalances'];
    foreach (Material::orderBy('id')->get()->values() as $index => $material) {
        expect($balances[$material->id]['available'])->toBe([49, 50, 51][$index]);
    }
    expect(Beneficiaria::orderBy('id')->get()->toArray())->toBe($original);
    $this->seed(PresentationDemoSeeder::class);
    expect(Atendimento::count())->toBe(24);
    expect(CessaoBomba::count())->toBe(8);
    expect(Distribuicao::count())->toBe(12);
    foreach (BombaLeite::all() as $pump) {
        $activeLoans = $pump->cessoes()->whereIn('situacao', ['ativa', 'atrasada'])->count();
        $activeMaintenance = $pump->manutencoes()->whereIn('situacao', ['aberta', 'em_andamento'])->count();
        expect($activeLoans)->toBeLessThanOrEqual(1);
        expect($activeLoans && $activeMaintenance)->toBeFalse();
        expect($pump->situacao)->toBe($activeLoans ? 'alugada' : ($activeMaintenance ? 'manutencao' : 'disponivel'));
    }
    $this->actingAs($manager);
    foreach (Atendimento::where('situacao', 'em_atendimento')->get() as $attendance) {
        $this->get(route('attendances.continue', $attendance))->assertOk();
    }
    foreach (Beneficiaria::all() as $beneficiary) {
        foreach (['attendances', 'pumps', 'donations', 'history'] as $tab) {
            $this->get(route('beneficiaries.show', ['beneficiaria' => $beneficiary, 'tab' => $tab]))->assertOk();
        }
    }
});
