<?php

namespace Tests\Feature;

use App\Models\Group;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PollCreationTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_group_member_can_create_a_poll_with_options(): void
    {
        $user = User::create([
            'name' => 'Nico Test',
            'email' => 'nico@example.com',
            'password' => 'password123',
        ]);
        $group = Group::create(['name' => 'Grupo de prueba']);
        $group->users()->attach($user->id);

        $this->withHeaders([
            'Authorization' => 'Bearer '.$user->createToken('web')->plainTextToken,
        ])->postJson("/api/groups/{$group->id}/polls", [
            'title' => '¿Qué hacemos el sábado?',
            'options' => ['Cine', 'Cena'],
        ])
            ->assertCreated()
            ->assertJsonPath('title', '¿Qué hacemos el sábado?')
            ->assertJsonCount(2, 'options');
    }
}
