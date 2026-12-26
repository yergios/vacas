using System.Net;
using System.Net.Http.Json;
using System.Text;

using Api.Configuration;
using Api.Dtos;

using IntegrationTests.TestSupport;

using Shouldly;

namespace IntegrationTests;

public sealed class PeopleEndpointTests
{
    private static readonly Uri People = new("/api/people", UriKind.Relative);

    private static Uri Url(string path) => new(path, UriKind.Relative);

    // The first sign-in, before anyone has set up a profile: the calendar is all there.
    [Theory]
    [Trait("Spec", "PPL-1")]
    [InlineData("/api/absences?from=2026-01-01&to=2026-12-31")]
    [InlineData("/api/bank-holidays/catalog?from=2026-01-01&to=2026-12-31")]
    [InlineData("/api/people")]
    public async Task AMemberWithoutAProfile_ReadsTheCalendar(string path)
    {
        using var app = new TestApp { Permissions = [] };
        using var client = app.CreateClient();

        using var response = await client.GetAsync(Url(path));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    [Trait("Spec", "PPL-1")]
    [Trait("Spec", "PPL-2")]
    public async Task AMember_CreatesTheirOwnProfileOnce_NamedByTheirClaims()
    {
        using var app = new TestApp(
            ("Auth:DevUser:Username", "jdoe"),
            ("Auth:DevUser:FirstName", "Jane"),
            ("Auth:DevUser:LastName", "Doe"))
        {
            Permissions = [],
        };
        using var client = app.CreateClient();

        using var created = await client.PostAsJsonAsync(People, new UpdatePersonRequest("JD", "CH-ZH"));

        created.StatusCode.ShouldBe(HttpStatusCode.Created);
        var person = (await created.Content.ReadFromJsonAsync<PersonDto>()).ShouldNotBeNull();
        person.Username.ShouldBe("jdoe");
        person.DisplayName.ShouldBe("JD");
        person.HomeCity.ShouldBe("CH-ZH");

        var stored = app.Query(db => db.People.Single());
        (stored.FirstName, stored.LastName).ShouldBe(("Jane", "Doe"));

        using var again = await client.PostAsJsonAsync(People, new UpdatePersonRequest("JD again", null));

        again.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        app.Query(db => db.People.Count()).ShouldBe(1);
    }

    [Fact]
    [Trait("Spec", "PPL-5")]
    public async Task APeopleManager_CreatesUpdatesAndDeletesSomeoneElsesProfile()
    {
        using var app = new TestApp { Permissions = [Permissions.PeopleManage] };
        using var client = app.CreateClient();

        using var created = await client.PostAsJsonAsync(
            Url("/api/admin/people"), new CreatePersonRequest("someone", "Some", "One", "Someone", null));

        created.StatusCode.ShouldBe(HttpStatusCode.Created);
        var person = (await created.Content.ReadFromJsonAsync<PersonDto>()).ShouldNotBeNull();
        person.Username.ShouldBe("someone");

        using var updated = await client.PutAsJsonAsync(
            Url($"/api/admin/people/{person.Id}"), new UpdatePersonRequest("Renamed", "CH-ZH"));

        updated.StatusCode.ShouldBe(HttpStatusCode.OK);
        var stored = app.Query(db => db.People.Single());
        (stored.DisplayName, stored.HomeCity).ShouldBe(("Renamed", "CH-ZH"));

        using var deleted = await client.DeleteAsync(Url($"/api/admin/people/{person.Id}"));

        deleted.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        app.Query(db => db.People.Any()).ShouldBeFalse();
    }

    // A person with no username can never sign in as themselves, and used to be created
    // anyway: 201 the first time, then 409 for every later one, since they all shared it.
    [Theory]
    [Trait("Spec", "PPL-5")]
    [Trait("Spec", "PPL-3")]
    [InlineData("""{"displayName":"X"}""")]
    [InlineData("""{"username":null,"displayName":"X"}""")]
    [InlineData("""{"username":"","displayName":"X"}""")]
    [InlineData("""{"username":"   ","displayName":"X"}""")]
    public async Task APeopleManager_CreatingSomeoneWithNoUsername_IsABadRequest(string body)
    {
        using var app = new TestApp { Permissions = [Permissions.PeopleManage] };
        using var client = app.CreateClient();

        foreach (var attempt in new[] { 1, 2 })
        {
            using var content = new StringContent(body, Encoding.UTF8, "application/json");
            using var response = await client.PostAsync(Url("/api/admin/people"), content);

            response.StatusCode.ShouldBe(HttpStatusCode.BadRequest, $"attempt {attempt}");
        }

        app.Query(db => db.People.Any()).ShouldBeFalse();
    }

    // Three people with 3, 1 and 0 vacation days in 2026, each a run of weekdays.
    private static void SeedVacations(TestApp app) => app.Seed(db =>
    {
        var most = Rows.Person("most");
        var some = Rows.Person("some");
        var none = Rows.Person("none");
        db.People.AddRange(most, some, none);
        db.Absences.AddRange(
            Rows.Vacation(most, new DateOnly(2026, 3, 2), new DateOnly(2026, 3, 4)),
            Rows.Vacation(some, new DateOnly(2026, 3, 9), new DateOnly(2026, 3, 9)));
    });

    [Theory]
    [Trait("Spec", "PPL-8")]
    [InlineData("vacation")]
    [InlineData("other")]
    public async Task SortingByAnAbsenceTotal_WithoutReportsRead_IsForbidden(string column)
    {
        using var app = new TestApp { Permissions = [Permissions.PeopleManage] };
        SeedVacations(app);
        using var client = app.CreateClient();

        using var response = await client.GetAsync(Url($"/api/people/paged?sortBy={column}&year=2026"));

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Theory]
    [Trait("Spec", "PPL-8")]
    [InlineData("asc", new[] { "none", "some", "most" })]
    [InlineData("desc", new[] { "most", "some", "none" })]
    public async Task SortingByAnAbsenceTotal_WithReportsRead_OrdersByIt(string direction, string[] expected)
    {
        using var app = new TestApp { Permissions = [Permissions.ReportsRead] };
        SeedVacations(app);
        using var client = app.CreateClient();

        var page = (await client.GetFromJsonAsync<PeoplePageResponse>(
            Url($"/api/people/paged?sortBy=vacation&sortDir={direction}&year=2026"))).ShouldNotBeNull();

        page.People.Select(p => p.Username).ShouldBe(expected);
    }

    [Fact]
    [Trait("Spec", "TAG-4")]
    [Trait("Spec", "TAG-6")]
    public async Task AMember_SetsTheirOwnTags_AndEveryoneReadsThem()
    {
        using var app = new TestApp(("Auth:DevUser:Username", "jdoe")) { Permissions = [] };
        using var client = app.CreateClient();

        using var created = await client.PostAsJsonAsync(People, new UpdatePersonRequest("JD", null, ["Backend"]));
        created.StatusCode.ShouldBe(HttpStatusCode.Created);

        using var updated = await client.PutAsJsonAsync(
            Url("/api/people/me"), new UpdatePersonRequest("JD", null, ["backend", "Ops"]));
        updated.StatusCode.ShouldBe(HttpStatusCode.OK);

        var all = (await client.GetFromJsonAsync<PeopleResponse>(People)).ShouldNotBeNull();
        all.Tags.Select(t => t.Name).ShouldBe(["Backend", "Ops"]);
        all.People.Single().TagIds.ShouldBe([.. all.Tags.Select(t => t.Id).Order()]);

        // The profile the app keeps for the signed-in member carries them too.
        var me = (await client.GetFromJsonAsync<PersonDto>(Url("/api/people/me"))).ShouldNotBeNull();
        me.TagIds.ShouldBe(all.People.Single().TagIds);
    }

    // Their own profile is all a member's update reaches: another's tags, and the tag
    // they share, are untouched by it.
    [Fact]
    [Trait("Spec", "TAG-4")]
    public async Task AMembersUpdate_LeavesAnotherMembersTagsAlone()
    {
        using var app = new TestApp(("Auth:DevUser:Username", "jdoe")) { Permissions = [] };
        using var client = app.CreateClient();
        using var created = await client.PostAsJsonAsync(People, new UpdatePersonRequest("JD", null, ["Backend"]));
        var backend = app.Query(db => db.Tags.Single().Id);
        app.Seed(db => db.People.Add(new() { Username = "other", DisplayName = "Other", CreatedBy = "admin" }));
        app.Seed(db => db.PersonTags.Add(new()
        {
            PersonId = db.People.Single(p => p.Username == "other").Id,
            TagId = backend,
        }));

        using var updated = await client.PutAsJsonAsync(Url("/api/people/me"), new UpdatePersonRequest("JD", null, []));
        updated.StatusCode.ShouldBe(HttpStatusCode.OK);

        app.Query(db => db.PersonTags.Select(pt => pt.PersonId).ToList())
            .ShouldBe([app.Query(db => db.People.Single(p => p.Username == "other").Id)]);
        app.Query(db => db.Tags.Select(t => t.Name).ToList()).ShouldBe(["Backend"]);

        using var forbidden = await client.PutAsJsonAsync(
            Url($"/api/admin/people/{app.Query(db => db.People.Single(p => p.Username == "other").Id)}"),
            new UpdatePersonRequest("Other", null, []));
        forbidden.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    public async Task AnInvalidTag_IsABadRequestNamingIt()
    {
        using var app = new TestApp(("Auth:DevUser:Username", "jdoe")) { Permissions = [] };
        using var client = app.CreateClient();

        using var response = await client.PostAsJsonAsync(
            People, new UpdatePersonRequest("JD", null, [new string('x', 41)]));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).ShouldContain("longer than 40 characters");
        app.Query(db => db.People.Count()).ShouldBe(0);
    }

    [Fact]
    [Trait("Spec", "PPL-5")]
    [Trait("Spec", "TAG-4")]
    public async Task APeopleManager_SetsSomeoneElsesTags()
    {
        using var app = new TestApp { Permissions = [Permissions.PeopleManage] };
        using var client = app.CreateClient();

        using var created = await client.PostAsJsonAsync(
            Url("/api/admin/people"), new CreatePersonRequest("someone", null, null, "Someone", null, ["Ops"]));
        var person = (await created.Content.ReadFromJsonAsync<PersonDto>()).ShouldNotBeNull();

        using var updated = await client.PutAsJsonAsync(
            Url($"/api/admin/people/{person.Id}"), new UpdatePersonRequest("Someone", null, ["Backend"]));

        updated.StatusCode.ShouldBe(HttpStatusCode.OK);
        app.Query(db => db.Tags.Select(t => t.Name).ToList()).ShouldBe(["Backend"]);
    }

    [Fact]
    [Trait("Spec", "PPL-7")]
    public async Task ThePagedList_FiltersByATag()
    {
        using var app = new TestApp { Permissions = [Permissions.PeopleManage] };
        using var client = app.CreateClient();
        foreach (var (username, tags) in new[] { ("alice", new[] { "Backend" }), ("bob", new[] { "Ops" }) })
            (await client.PostAsJsonAsync(
                Url("/api/admin/people"), new CreatePersonRequest(username, null, null, username, null, tags))).Dispose();
        var backend = app.Query(db => db.Tags.Single(t => t.Name == "Backend").Id);

        var page = (await client.GetFromJsonAsync<PeoplePageResponse>(Url($"/api/people/paged?tag={backend}"))).ShouldNotBeNull();

        page.People.Select(p => p.Username).ShouldBe(["alice"]);
        page.Tags.Select(t => t.Name).ShouldBe(["Backend", "Ops"]);
    }

    [Fact]
    [Trait("Spec", "TAG-5")]
    public async Task APeopleManager_RenamesATag_AndARenameOntoAnotherIsAConflict()
    {
        using var app = new TestApp { Permissions = [Permissions.PeopleManage] };
        using var client = app.CreateClient();
        (await client.PostAsJsonAsync(
            Url("/api/admin/people"), new CreatePersonRequest("alice", null, null, "Alice", null, ["Bakend", "Ops"]))).Dispose();
        var bakend = app.Query(db => db.Tags.Single(t => t.Name == "Bakend").Id);

        using var renamed = await client.PutAsJsonAsync(Url($"/api/admin/tags/{bakend}"), new RenameTagRequest("Backend"));

        renamed.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await renamed.Content.ReadFromJsonAsync<TagDto>()).ShouldBe(new TagDto(bakend, "Backend"));

        using var clash = await client.PutAsJsonAsync(Url($"/api/admin/tags/{bakend}"), new RenameTagRequest("ops"));
        clash.StatusCode.ShouldBe(HttpStatusCode.Conflict);

        using var missing = await client.PutAsJsonAsync(Url("/api/admin/tags/999"), new RenameTagRequest("Other"));
        missing.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}
