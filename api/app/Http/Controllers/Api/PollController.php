<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Group;
use App\Models\Poll;
use App\Models\PollOption;
use App\Models\PollVote;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PollController extends Controller
{
    public function index(Request $request, Group $group)
    {
        $this->ensureGroupMember($request->user(), $group);

        $polls = $group->polls()
            ->whereNull('completed_at')
            ->with(['options' => fn ($query) => $query->withCount('votes')])
            ->latest('id')
            ->get();

        return response()->json($polls->map(fn (Poll $poll) => $this->present($poll, $request->user()))->values());
    }

    public function store(Request $request, Group $group)
    {
        $this->ensureGroupMember($request->user(), $group);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'closes_at' => ['nullable', 'date'],
            'multiple_choices' => ['sometimes', 'boolean'],
            'options' => ['required', 'array', 'min:2', 'max:10'],
            'options.*' => ['required', 'string', 'max:255', 'distinct'],
        ]);

        $poll = DB::transaction(function () use ($request, $group, $validated) {
            $poll = $group->polls()->create([
                'creator_id' => $request->user()->id,
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'closes_at' => $validated['closes_at'] ?? null,
                'multiple_choices' => $validated['multiple_choices'] ?? false,
            ]);

            foreach ($validated['options'] as $position => $label) {
                $poll->options()->create(['label' => $label, 'position' => $position]);
            }

            return $poll;
        });

        return response()->json($this->present($poll->fresh(['options']), $request->user()), 201);
    }

    public function show(Request $request, Poll $poll)
    {
        $this->ensurePollMember($request->user(), $poll);

        return response()->json($this->present($poll->load(['options' => fn ($query) => $query->withCount('votes')]), $request->user()));
    }

    public function update(Request $request, Poll $poll)
    {
        $this->ensurePollMember($request->user(), $poll);

        if ($poll->completed_at !== null) {
            return response()->json(['message' => 'No se puede editar una encuesta completada.'], 422);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'closes_at' => ['nullable', 'date'],
            'multiple_choices' => ['sometimes', 'boolean'],
            'options' => ['required', 'array', 'min:2', 'max:10'],
            'options.*' => ['required', 'string', 'max:255', 'distinct'],
        ]);

        DB::transaction(function () use ($poll, $validated) {
            $poll->update([
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'closes_at' => $validated['closes_at'] ?? null,
                'multiple_choices' => $validated['multiple_choices'] ?? false,
            ]);

            $options = $poll->options()->withCount('votes')->get()->values();
            $labels = $validated['options'];

            foreach ($labels as $position => $label) {
                if (isset($options[$position])) {
                    $options[$position]->update([
                        'label' => $label,
                        'position' => $position,
                    ]);
                    continue;
                }

                $poll->options()->create([
                    'label' => $label,
                    'position' => $position,
                ]);
            }

            foreach ($options->slice(count($labels)) as $option) {
                if ($option->votes_count > 0) {
                    abort(422, 'No se puede quitar una opción que ya tiene votos.');
                }

                $option->delete();
            }
        });

        return response()->json($this->present($poll->fresh(['options']), $request->user()));
    }

    public function vote(Request $request, Poll $poll)
    {
        $this->ensurePollMember($request->user(), $poll);
        $validated = $request->validate(['option_id' => ['required', 'integer', 'exists:poll_options,id']]);

        if ($poll->closes_at?->isPast()) {
            return response()->json(['message' => 'Esta encuesta ya está cerrada.'], 422);
        }

        $optionBelongsToPoll = $poll->options()->whereKey($validated['option_id'])->exists();
        if (! $optionBelongsToPoll) {
            return response()->json(['message' => 'La opción no pertenece a esta encuesta.'], 422);
        }

        DB::transaction(function () use ($request, $poll, $validated) {
            if (! $poll->multiple_choices) {
                $poll->votes()->where('user_id', $request->user()->id)->delete();
            }

            PollVote::firstOrCreate([
                'poll_id' => $poll->id,
                'option_id' => $validated['option_id'],
                'user_id' => $request->user()->id,
            ]);
        });

        return response()->json($this->present($poll->fresh(['options']), $request->user()));
    }

    public function removeVote(Request $request, Poll $poll)
    {
        $this->ensurePollMember($request->user(), $poll);
        $validated = $request->validate(['option_id' => ['required', 'integer', 'exists:poll_options,id']]);

        $poll->votes()
            ->where('user_id', $request->user()->id)
            ->where('option_id', $validated['option_id'])
            ->delete();

        return response()->json($this->present($poll->fresh(['options']), $request->user()));
    }

    public function complete(Request $request, Poll $poll)
    {
        $this->ensurePollMember($request->user(), $poll);

        $poll->update(['completed_at' => now()]);

        return response()->json($this->present($poll->fresh(['options']), $request->user()));
    }

    private function present(Poll $poll, User $user): array
    {
        $poll->load(['options' => fn ($query) => $query->withCount('votes')]);
        $totalVotes = $poll->options->sum('votes_count');
        $myVotes = $poll->votes()->where('user_id', $user->id)->pluck('option_id')->values()->all();

        return [
            'id' => $poll->id,
            'group_id' => $poll->group_id,
            'title' => $poll->title,
            'description' => $poll->description,
            'closes_at' => $poll->closes_at,
            'completed_at' => $poll->completed_at,
            'completed' => $poll->completed_at !== null,
            'closed' => $poll->completed_at !== null || ($poll->closes_at?->isPast() ?? false),
            'multiple_choices' => $poll->multiple_choices,
            'created_at' => $poll->created_at,
            'total_votes' => $totalVotes,
            'my_votes' => $myVotes,
            'options' => $poll->options->map(fn (PollOption $option) => [
                'id' => $option->id,
                'label' => $option->label,
                'position' => $option->position,
                'votes' => $option->votes_count,
                'votes_count' => $option->votes_count,
                'percentage' => $totalVotes > 0 ? round(($option->votes_count / $totalVotes) * 100) : 0,
            ])->values()->all(),
        ];
    }

    private function ensureGroupMember(User $user, Group $group): void
    {
        if (! $user->groups()->where('groups.id', $group->id)->exists()) {
            abort(404);
        }
    }

    private function ensurePollMember(User $user, Poll $poll): void
    {
        $poll->loadMissing('group');
        $this->ensureGroupMember($user, $poll->group);
    }
}
