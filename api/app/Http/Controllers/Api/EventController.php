<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventAttendance;
use App\Models\User;
use Illuminate\Http\Request;

class EventController extends Controller
{
    public function index(Request $request)
    {
        $events = Event::query()
            ->whereHas('group.users', fn ($query) => $query->where('users.id', $request->user()->getKey()))
            ->with(['group', 'creator', 'attendances.user'])
            ->orderBy('starts_at')
            ->get()
            ->map(fn (Event $event) => $this->present($event, $request->user()));

        return response()->json($events);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'group_id' => ['required', 'integer', 'exists:groups,id'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'starts_at' => ['nullable', 'date'],
            'location_name' => ['nullable', 'string', 'max:255'],
            'location_address' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'in:draft,organizing,confirmed,finished,cancelled'],
        ]);

        $user = $request->user();
        $this->ensureGroupMember($user, $validated['group_id']);
        $event = $user->createdEvents()->create($validated + ['status' => $validated['status'] ?? 'organizing']);
        $this->seedAttendances($event);

        return response()->json($this->present($event->fresh(['group', 'creator', 'attendances.user']), $user), 201);
    }

    public function show(Request $request, Event $event)
    {
        $this->ensureEventGroupMember($request->user(), $event);
        return response()->json($this->present($event->load(['group', 'creator', 'attendances.user']), $request->user()));
    }

    public function update(Request $request, Event $event)
    {
        $this->ensureEventGroupMember($request->user(), $event);
        $validated = $request->validate([
            'group_id' => ['sometimes', 'required', 'integer', 'exists:groups,id'],
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],
            'starts_at' => ['sometimes', 'nullable', 'date'],
            'location_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'location_address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'status' => ['sometimes', 'in:draft,organizing,confirmed,finished,cancelled'],
        ]);
        if (isset($validated['group_id'])) $this->ensureGroupMember($request->user(), $validated['group_id']);
        $event->update($validated);
        $this->seedAttendances($event);
        return response()->json($this->present($event->fresh(['group', 'creator', 'attendances.user']), $request->user()));
    }

    public function attendance(Request $request, Event $event)
    {
        $this->ensureEventGroupMember($request->user(), $event);
        $validated = $request->validate(['status' => ['required', 'in:confirmed,pending,declined']]);
        EventAttendance::updateOrCreate(
            ['event_id' => $event->id, 'user_id' => $request->user()->id],
            ['status' => $validated['status']],
        );
        return response()->json($this->present($event->fresh(['group', 'creator', 'attendances.user']), $request->user()));
    }

    public function position(Request $request, Event $event)
    {
        $this->ensureEventGroupMember($request->user(), $event);
        $validated = $request->validate(['x' => ['required', 'numeric'], 'y' => ['required', 'numeric']]);
        $event->update(['position_x' => $validated['x'], 'position_y' => $validated['y']]);
        return response()->json(['position_x' => $event->position_x, 'position_y' => $event->position_y]);
    }

    public function destroy(Request $request, Event $event)
    {
        $this->ensureEventGroupMember($request->user(), $event);
        $event->delete();
        return response()->noContent();
    }

    private function seedAttendances(Event $event): void
    {
        foreach ($event->group()->first()->users()->pluck('users.id') as $userId) {
            EventAttendance::firstOrCreate(['event_id' => $event->id, 'user_id' => $userId], ['status' => 'pending']);
        }
    }

    private function present(Event $event, User $viewer): array
    {
        $event->loadMissing('attendances.user');
        $attendances = $event->attendances->map(fn ($attendance) => [
            'user_id' => $attendance->user_id,
            'status' => $attendance->status,
            'user' => [
                'id' => $attendance->user->id,
                'name' => $attendance->user->name,
                'avatar_preference' => $attendance->user->avatarPreference,
            ],
        ])->values();

        return array_merge($event->toArray(), [
            'attendances' => $attendances,
            'confirmed_count' => $attendances->where('status', 'confirmed')->count(),
            'my_attendance' => $attendances->firstWhere('user_id', $viewer->id)['status'] ?? 'pending',
        ]);
    }

    private function ensureGroupMember(User $user, int|string $groupId): void
    {
        if (!$user->groups()->where('groups.id', $groupId)->exists()) abort(403, 'No perteneces a este grupo.');
    }

    private function ensureEventGroupMember(User $user, Event $event): void
    {
        if (!$user->groups()->where('groups.id', $event->group_id)->exists()) abort(404);
    }
}
