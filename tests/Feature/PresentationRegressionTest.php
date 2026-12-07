<?php

use App\Models\Atendimento;
use App\Models\Beneficiaria;
use App\Models\BombaLeite;
use App\Models\CategoriaMaterial;
use App\Models\CessaoBomba;
use App\Models\Distribuicao;
use App\Models\LocalAtendimento;
use App\Models\Material;
use App\Models\ModeloBomba;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->manager = User::factory()->administrador()->create();
    $this->beneficiary = Beneficiaria::create(['nome' => 'Mãe Revisão', 'cpf' => '12345678909', 'email' => 'revisao@example.test', 'telefone' => '47999991111', 'telefone_alternativo' => '', 'origem_cadastro' => 'busca_espontanea', 'situacao' => 'ativo']);
    $model = ModeloBomba::create(['fabricante' => 'Revisão', 'modelo' => 'Modelo']);
    $this->pump = BombaLeite::create(['codigo' => 'REV-1', 'id_modelo' => $model->id, 'situacao' => 'disponivel', 'origem' => 'doacao']);
    $this->actingAs($this->manager);
});

function presentationRentalPayload($test, array $overrides = []): array
{
    return array_merge(['contract_type' => 'aluguel', 'pump' => $test->pump->id, 'beneficiary' => $test->beneficiary->id, 'withdrawn_at' => '2026-09-01', 'expected_return' => '2027-03-31', 'monthly_fee' => '120,50', 'due_day' => 10, 'billing_method' => 'pix', 'first_billing_at' => '2026-09-10', 'term_signed' => 0], $overrides);
}

it('shows linked records in every beneficiary tab without mixing beneficiaries', function () {
    $location = LocalAtendimento::create(['nome' => 'Local da revisão']);
    $attendance = Atendimento::create(['data_hora' => '2026-09-10 10:00:00', 'modalidade' => 'presencial', 'id_local' => $location->id, 'situacao' => 'realizado', 'rascunho' => false, 'id_beneficiaria' => $this->beneficiary->id, 'id_usuario' => $this->manager->id]);
    $this->post(route('pumps.loans.store'), presentationRentalPayload($this))->assertSessionHasNoErrors();
    $category = CategoriaMaterial::create(['nome' => 'Higiene', 'ativo' => true]);
    $material = Material::create(['nome' => 'Fralda da revisão', 'id_categoria' => $category->id, 'unidade_medida' => 'pacote', 'estoque_minimo' => 1]);
    $distribution = Distribuicao::create(['id_beneficiaria' => $this->beneficiary->id, 'id_usuario' => $this->manager->id, 'data_hora' => '2026-09-11 10:00:00', 'situacao' => 'entregue']);
    $distribution->itens()->create(['id_material' => $material->id, 'quantidade' => 2]);
    foreach (['attendances' => 'Local da revisão', 'pumps' => 'REV-1', 'donations' => 'Fralda da revisão', 'history' => 'Saída de bomba'] as $tab => $text) {
        $this->get(route('beneficiaries.show', ['beneficiaria' => $this->beneficiary, 'tab' => $tab]))->assertOk()->assertSee($text);
    }
    $other = Beneficiaria::create(['nome' => 'Outra mãe', 'cpf' => '98765432100', 'email' => 'outra@example.test', 'telefone' => '47999992222', 'telefone_alternativo' => '', 'origem_cadastro' => 'busca_espontanea', 'situacao' => 'ativo']);
    foreach (['attendances', 'pumps', 'donations'] as $tab) {
        $this->get(route('beneficiaries.show', ['beneficiaria' => $other, 'tab' => $tab]))->assertOk()->assertDontSee('Local da revisão')->assertDontSee('REV-1')->assertDontSee('Fralda da revisão');
    }
});

it('submits the list deactivation confirmation using PATCH', function () {
    $html = $this->get(route('beneficiaries.index'))->assertOk()->getContent();
    $document = new DOMDocument;
    @$document->loadHTML('<?xml encoding="UTF-8">'.$html);
    $xpath = new DOMXPath($document);
    $forms = $xpath->query('//form[@action="'.route('beneficiaries.deactivate', $this->beneficiary).'"]');
    expect($forms->length)->toBe(1);
    expect($xpath->query('.//input[@name="_method" and @value="PATCH"]', $forms->item(0))->length)->toBe(1);
    $this->patch(route('beneficiaries.deactivate', $this->beneficiary))->assertRedirect();
    expect($this->beneficiary->fresh()->situacao)->toBe('inativo');
});

it('preserves decimal rental amounts', function ($amount) {
    $this->post(route('pumps.loans.store'), presentationRentalPayload($this, ['monthly_fee' => $amount]))->assertSessionHasNoErrors();
    expect(CessaoBomba::firstOrFail()->valor_mensalidade)->toBe('120.50');
})->with(['decimal point' => '120.50', 'numeric' => 120.50, 'Brazilian' => 'R$ 120,50']);

it('rejects a return before withdrawal without changing the contract', function () {
    $this->post(route('pumps.loans.store'), presentationRentalPayload($this))->assertSessionHasNoErrors();
    $this->patch(route('pumps.loans.return', $this->pump), ['returned_at' => '2026-08-31'])->assertSessionHasErrors('returned_at');
    expect(CessaoBomba::firstOrFail()->situacao)->toBe('ativa');
    expect($this->pump->fresh()->situacao)->toBe('alugada');
});

it('reconciles missed installments before returning a rental and stops future billing', function () {
    $this->post(route('pumps.loans.store'), presentationRentalPayload($this))->assertSessionHasNoErrors();
    $loan = CessaoBomba::firstOrFail();
    $this->patch(route('pumps.loans.return', $this->pump), ['returned_at' => '2026-11-15'])->assertSessionHasNoErrors();
    expect($loan->pagamentos()->count())->toBe(3);
    expect($loan->pagamentos()->whereDate('data_vencimento', '2026-10-10')->value('situacao'))->toBe('atrasado');
    $this->artisan('rentals:generate-payments', ['--date' => '2027-01-31'])->assertSuccessful();
    expect($loan->pagamentos()->count())->toBe(3);
});

it('does not duplicate existing installments when returning on a due date', function () {
    $this->post(route('pumps.loans.store'), presentationRentalPayload($this))->assertSessionHasNoErrors();
    $loan = CessaoBomba::firstOrFail();
    $this->artisan('rentals:generate-payments', ['--date' => '2026-10-10'])->assertSuccessful();
    $this->patch(route('pumps.loans.return', $this->pump), ['returned_at' => '2026-11-10'])->assertSessionHasNoErrors();
    expect($loan->pagamentos()->count())->toBe(3);
    expect($loan->pagamentos()->whereDate('data_vencimento', '2026-11-10')->value('situacao'))->toBe('pendente');
});
