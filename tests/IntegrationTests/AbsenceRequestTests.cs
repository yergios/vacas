using System.Net;
using System.Net.Http.Json;

using IntegrationTests.TestSupport;

using Shouldly;

namespace IntegrationTests;

public sealed class AbsenceRequestTests
{
    // Through the endpoint rather than Validator.TryValidateObject: the limit sits on the
    // record's constructor parameter, which only the minimal API validation reads. A request
    // that got past it would reach the handler and answer 404, the caller having no profile.
    [Theory]
    [Trait("Spec", "ABS-3")]
    [InlineData(500, HttpStatusCode.NotFound)]
    [InlineData(501, HttpStatusCode.BadRequest)]
    public async Task ANoteOverFiveHundredCharacters_IsABadRequest(int length, HttpStatusCode expected)
    {
        using var app = new TestApp();
        using var client = app.CreateClient();

        using var response = await client.PostAsJsonAsync(
            new Uri("/api/absences", UriKind.Relative),
            new { startDate = "2026-03-02", endDate = "2026-03-06", type = "Vacation", note = new string('x', length) });

        response.StatusCode.ShouldBe(expected);
    }

    // Through the endpoint too, for create and update alike, which share the request. A
    // request that passes reaches the handler and answers 404, the caller having no profile
    // and the absence not existing. 2026-03-02 is a Monday.
    [Theory]
    [Trait("Spec", "ABS-13")]
    [InlineData("POST", "2026-03-02", "2026-03-06", HttpStatusCode.NotFound)]
    [InlineData("POST", "2026-03-07", "2026-03-09", HttpStatusCode.BadRequest)]
    [InlineData("PUT", "2026-03-02", "2026-03-08", HttpStatusCode.BadRequest)]
    [InlineData("PUT", "2026-03-05", "2026-03-10", HttpStatusCode.NotFound)]
    public async Task AnAbsenceStartingOrEndingOnAWeekend_IsABadRequest(
        string method, string start, string end, HttpStatusCode expected)
    {
        using var app = new TestApp();
        using var client = app.CreateClient();

        using var request = new HttpRequestMessage(
            new HttpMethod(method),
            new Uri(method == "POST" ? "/api/absences" : "/api/absences/1", UriKind.Relative))
        {
            Content = JsonContent.Create(new { startDate = start, endDate = end, type = "Vacation" }),
        };
        using var response = await client.SendAsync(request);

        response.StatusCode.ShouldBe(expected);
    }
}
